import "server-only";

import { extractSizeFromTitle } from "@/modules/catalog/titles";
import { revalidateStorefrontListings } from "@/modules/storefront/server/revalidate";
import { type Actor, authorize } from "@/server/auth/permissions";
import type { AllegroOfferFromListing } from "../../schemas";
import { parseSignature } from "../../signature";
import { getAllAllegroOffers } from "./allegroListing";
import { maybeEnrichLegacyForAl1Signature } from "./legacyProduct";
import {
  getProductsBySignature,
  updateOffersIdsForMatchingProductsStep,
  updateSkuForMatchingProductsStep,
} from "./matchingProducts";
import { fillAvailabilityFromSizingTableIfNeeded } from "./sizingTableSyncHelpers";
import {
  delay,
  getOfferFromDBBySignature,
  groupAl1OffersBySignature,
  resolveSkuForOffer,
} from "./syncOffersHelpers";
import { syncAl1SizesForSignature } from "./syncSizes";

const syncAL1Offers = async (offers: AllegroOfferFromListing[]) => {
  console.log(`🚀 AL1: Starting synchronization of ${offers.length} offers`);

  const offersBySignature = groupAl1OffersBySignature(offers);

  console.log(`🔍 Found ${offersBySignature.size} unique signatures`);

  let processedSignatures = 0;
  const skippedSignatures = 0;
  const errorCount = 0;
  const totalSignatures = offersBySignature.size;

  // Przetwarzaj każdą grupę signature sekwencyjnie
  for (const [signature, groupedOffers] of offersBySignature) {
    console.log(
      `🔄 AL1: Processing signature ${
        processedSignatures + 1
      }/${totalSignatures}: "${signature}" with ${groupedOffers.length} sizes`,
    );

    let existingOffer = await getOfferFromDBBySignature(signature);
    const matchingProducts = await getProductsBySignature(signature);
    console.log(
      `🎯 Found ${matchingProducts.length} matching products for signature: ${signature}`,
    );

    const SKU = await resolveSkuForOffer(existingOffer);
    const parsed = parseSignature(signature);

    let legacySizingTableId: string | undefined;

    existingOffer = await syncAl1SizesForSignature({
      signature,
      groupedOffers,
      SKU,
      existingOffer,
    });

    if (matchingProducts.length === 0 && existingOffer?.id) {
      const representativeOffer = groupedOffers[0];
      const representativeSize = extractSizeFromTitle(
        representativeOffer.name,
      ) as string;

      const result = await maybeEnrichLegacyForAl1Signature({
        signature,
        groupedOffers,
        representativeOffer,
        representativeSize,
        existingOffer,
        parsed,
      });

      existingOffer = result.existingOffer;
      legacySizingTableId = result.legacySizingTableId;

      // Uzupełnij availability o rozmiary z tabeli rozmiarów tylko dla legacy.
      // Przykład: tabela ma 25-30, na Allegro są 26 i 27 -> dopisz 25,28,29,30 z value="0".
      if (existingOffer?.id) {
        existingOffer = await fillAvailabilityFromSizingTableIfNeeded({
          signature,
          existingOffer,
          matchingProducts,
          legacySizingTableId,
          getOfferFromDBBySignature,
        });
      }
    }

    await updateOffersIdsForMatchingProductsStep({
      matchingProducts,
      existingOffer,
      colorVariantName: parsed.colorVariantName,
    });

    await updateSkuForMatchingProductsStep({
      matchingProducts,
      SKU,
      colorVariantName: parsed.colorVariantName,
    });

    processedSignatures++;

    // Delay między signature aby uniknąć rate limiting (150ms)
    if (processedSignatures < totalSignatures) {
      await delay(150);
    }
  }

  console.log(`🏁 AL1: Synchronization completed!`);
  console.log(`✅ Processed: ${processedSignatures} signatures`);
  console.log(`⚠️  Skipped: ${skippedSignatures} signatures`);
  console.log(`❌ Errors: ${errorCount}`);
};

export const syncAllegroOffers = async (
  actor: Actor,
  channel: "AL1" = "AL1",
  batch: number = 0,
) => {
  authorize(actor, "panel.access");

  const BATCH_SIZE = 200; // Liczba ofert na batch (zmniejszona z uwagi na timeout)

  console.log(
    `🚀 Starting Allegro offers synchronization for ${channel}, batch ${batch}...`,
  );

  // Pobierz wszystkie oferty dla danego kanału
  console.log(`📥 Fetching ${channel} offers...`);
  const allOffers = await getAllAllegroOffers();
  console.log(`✅ Found ${allOffers.length} ${channel} offers`);

  // Oblicz zakres dla tego batcha
  const startIndex = batch * BATCH_SIZE;
  const endIndex = Math.min(startIndex + BATCH_SIZE, allOffers.length);
  const batchOffers = allOffers.slice(startIndex, endIndex);

  console.log(
    `📦 Processing batch ${batch}: offers ${startIndex}-${endIndex} (${batchOffers.length} offers)`,
  );

  // Sprawdź czy są kolejne batche
  const hasMoreInChannel = endIndex < allOffers.length;
  const nextBatch = hasMoreInChannel ? batch + 1 : 0;
  // Ostatnia paczka AL1 kończy job (AL2 zostało usunięte).
  const hasMore = hasMoreInChannel;

  try {
    if (batchOffers.length > 0) {
      console.log(`🔄 Starting AL1 batch ${batch} synchronization...`);
      await syncAL1Offers(batchOffers);
      console.log(`✅ AL1 batch ${batch} synchronization completed`);
    }

    // Zwróć informacje o tym czy są kolejne batche
    const result: {
      success: true;
      channel: string;
      batch: number;
      processedOffers: number;
      totalOffers: number;
      hasMore: boolean;
      nextBatch: number;
      AL1?: { success: true; offersCount: number };
    } = {
      success: true,
      channel,
      batch,
      processedOffers: batchOffers.length,
      totalOffers: allOffers.length,
      hasMore,
      nextBatch,
    };

    // Tylko dla ostatniego batcha zwróć pełne wyniki
    if (!hasMore) {
      result.AL1 = {
        success: true,
        offersCount: allOffers.length,
      };
    }

    try {
      revalidateStorefrontListings();
    } catch (revalidateError) {
      console.error(
        "Nie udało się zrewalidować listingów po batchu sync Allegro:",
        revalidateError,
      );
    }

    return result;
  } catch (error) {
    console.error(
      `❌ ${channel} batch ${batch} synchronization failed:`,
      error,
    );
    throw error;
  }
};
