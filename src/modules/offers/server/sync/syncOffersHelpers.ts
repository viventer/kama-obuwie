import "server-only";

import { generateUniqueSKU } from "@/modules/catalog/server/skuInternal";
import {
  cleanOldExternalId,
  parseExternalId,
} from "@/modules/offers/externalId";
import type { AllegroOfferFromListing, Offer } from "@/modules/offers/schemas";
import { adminDB } from "@/server/firebase";
import { patchOffer } from "../store";

export const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export const getOfferFromDBBySignature = async (
  signature: string,
): Promise<Offer | null> => {
  const existingOfferQuery = await adminDB
    .collection("offers")
    .where("signature", "==", signature)
    .limit(1)
    .get();

  if (existingOfferQuery.empty) {
    return null;
  }

  const existingOffer = existingOfferQuery.docs[0];
  return { ...existingOffer.data(), id: existingOffer.id } as Offer;
};

export const updateOfferInDB = async (
  offerData: Offer,
  updateData: {
    allegroId: string;
    size: string;
    SKU?: string;
    availability?: string;
  },
) => {
  const { size, allegroId, availability, SKU } = updateData;

  // updateOffer robi Firestore update() na polach najwyższego poziomu, więc
  // cały obiekt allegroOffersIds jest nadpisywany. Spread istniejącego AL2
  // zachowuje historyczne klucze AL2.
  const updatedOffer = {
    ...offerData,
    allegroOffersIds: {
      AL1: {
        ...offerData.allegroOffersIds?.AL1,
        [size]: allegroId,
      },
      AL2: {
        ...offerData.allegroOffersIds?.AL2,
      },
    },
    availability: {
      ...offerData.availability,
      [size]: {
        value: availability as string,
      },
    },
    SKU,
  };

  await patchOffer(offerData.id as string, updatedOffer);
};

export const groupAl1OffersBySignature = (
  offers: AllegroOfferFromListing[],
): Map<string, AllegroOfferFromListing[]> => {
  const offersBySignature = new Map<string, AllegroOfferFromListing[]>();

  for (const offer of offers) {
    if (!offer.external?.id) {
      console.log(
        `⚠️  AL1: Skipping offer "${offer.name}" - missing external.id`,
      );
      continue;
    }

    const cleanedExternalId = cleanOldExternalId(offer.external.id);
    const { signature } = parseExternalId(cleanedExternalId);
    if (!signature || signature.trim() === "") {
      console.log(`⚠️  AL1: Skipping offer "${offer.name}" - empty signature`);
      continue;
    }

    if (!offersBySignature.has(signature)) {
      offersBySignature.set(signature, []);
    }
    offersBySignature.get(signature)!.push(offer);
  }

  return offersBySignature;
};

export const resolveSkuForOffer = async (existingOffer: Offer | null) => {
  if (existingOffer?.SKU) {
    const SKU = existingOffer.SKU;
    console.log(`✅ Using existing SKU: ${SKU}`);
    return SKU;
  }

  const SKU = await generateUniqueSKU();
  console.log(`🆕 Generated new SKU: ${SKU}`);
  return SKU;
};
