import "server-only";

import {
  extractSizeFromTitle,
  removeSizeFromTitle,
} from "@/modules/catalog/titles";
import {
  buildExternalId,
  cleanOldExternalId,
  parseExternalId,
} from "@/modules/offers/externalId";
import type { AllegroOfferFromListing, Offer } from "@/modules/offers/schemas";
import { parseSignature } from "@/modules/offers/signature";
import { getAllegroOffer, patchAllegroOffer } from "../allegro/offers";
import { insertOffer } from "../store";
import {
  getOfferFromDBBySignature,
  updateOfferInDB,
} from "./syncOffersHelpers";

/** Saves every size of one model in our offer and writes our external id to Allegro. */
export const syncAl1SizesForSignature = async (params: {
  signature: string;
  groupedOffers: AllegroOfferFromListing[];
  SKU: string;
  existingOffer: Offer | null;
}): Promise<Offer | null> => {
  const { signature, groupedOffers, SKU } = params;
  let { existingOffer } = params;

  const processedSizes = new Set<string>();

  for (const offer of groupedOffers) {
    const size = extractSizeFromTitle(offer.name) as string;
    if (processedSizes.has(size)) {
      console.log(`⚠️  AL1: Skipping duplicate size ${size} for ${signature}`);
      continue;
    }
    processedSizes.add(size);

    console.log(`📦 Processing size ${size} for ${signature}`);

    const forceZeroAvailability =
      shouldForceZeroAvailabilityForListingOffer(offer);
    const availabilityForDb = forceZeroAvailability
      ? "0"
      : offer.stock.available.toString();

    try {
      if (forceZeroAvailability) {
        console.log(
          `⚠️  AL1: Offer is ENDED but has stock.available=${offer.stock.available} (id=${offer.id}). Forcing stock to 0 on Allegro + DB.`,
        );

        try {
          const allegroOfferDetails = await getAllegroOffer(offer.id);

          await patchAllegroOffer(offer.id, {
            stock: {
              available: 0,
              unit: allegroOfferDetails.stock.unit,
            },
          });
        } catch (e) {
          console.warn(
            `⚠️  AL1: Failed to force stock.available=0 on Allegro for offerId=${offer.id}. Will still store availability=0 in DB.`,
            e,
          );
        }
      }

      await patchAllegroOffer(offer.id, {
        external: {
          id: buildExternalId({ signature, SKU, size }),
        },
      });

      if (existingOffer?.id) {
        await updateOfferInDB(existingOffer, {
          size,
          allegroId: offer.id,
          availability: availabilityForDb,
          SKU,
        });

        existingOffer = await getOfferFromDBBySignature(signature);
      } else {
        const transformedOffer = transformListingOffer(
          offer,
          SKU,
          existingOffer?.productId || undefined,
        );

        if (forceZeroAvailability) {
          transformedOffer.availability[size] = { value: "0" };
        }

        const createdOfferId = await insertOffer(transformedOffer);
        console.log(`✨ Created new offer with ID: ${createdOfferId}`);

        existingOffer = await getOfferFromDBBySignature(signature);
      }

      console.log(`✅ AL1: Successfully processed size ${size}`);
    } catch (sizeError: unknown) {
      const message =
        sizeError instanceof Error ? sizeError.message : String(sizeError);
      console.error(
        `❌ AL1: Error processing size ${size} for signature "${signature}":`,
        message,
      );
    }
  }

  return existingOffer;
};

const shouldForceZeroAvailabilityForListingOffer = (
  offer: AllegroOfferFromListing,
): boolean => {
  return (
    (offer.publication?.status === "ENDED" ||
      offer.publication?.status === "INACTIVE") &&
    offer.stock.available > 0
  );
};

const transformListingOffer = (
  offer: AllegroOfferFromListing,
  SKU: string,
  productId?: string,
): Offer => {
  const size = extractSizeFromTitle(offer.name) as string;
  const cleanedTitle = removeSizeFromTitle(offer.name);

  const externalId = offer.external?.id || "";
  const cleanedExternalId = cleanOldExternalId(externalId);
  const { signature } = parseExternalId(cleanedExternalId);

  const finalSignature = signature.trim() || "";

  const parsedSignature = parseSignature(finalSignature);
  const parsedColorVariantName = parsedSignature.colorVariantName;

  const al1Amount = offer.sellingMode.price.amount;

  const transformedOffer: Offer = {
    title: cleanedTitle,
    productId: productId || null,
    thumbnail: offer.primaryImage.url,
    signature: finalSignature,
    colorVariantName: parsedColorVariantName,
    sellingPrices: {
      AL1: al1Amount,
      DTC: al1Amount,
      POS: al1Amount,
    },
    initialSellingPrices: {
      AL1: al1Amount,
      DTC: al1Amount,
      POS: al1Amount,
    },
    createdAt: offer.publication?.startedAt || new Date().toISOString(),
    shippingRates: {
      AL1: {
        allegroId: offer.delivery.shippingRates.id,
      },
    },
    returnPolicy: {
      AL1: offer.afterSalesServices.returnPolicy.id,
    },
    impliedWarranty: {
      AL1: offer.afterSalesServices.impliedWarranty.id,
    },
    availability: {
      [size]: {
        value: offer.stock.available.toString(),
      },
    },
    allegroOffersIds: {
      AL1: {
        [size]: offer.id,
      },
    },
    SKU,
  };

  if (offer.afterSalesServices?.warranty?.id) {
    transformedOffer.warranty = {
      AL1: offer.afterSalesServices.warranty.id,
    };
  }

  return transformedOffer;
};
