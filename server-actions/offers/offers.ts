"use server";

import { revalidatePath } from "next/cache";
import { adminDB } from "@/firebase/firebaseAdmin";
import { Offer, OfferSchema } from "@/firebase/schemas/offersSchemas";
import { verifyUser } from "../auth/auth";
import { PostOfferBody } from "@/app/api/allegro/offers/route";
import { PostOfferFormValues } from "@/components/adminPanel/offers/forms/PostOfferForm";
import { OfferWithId } from "@/firebase/schemas/offersSchemas";
import {
  CategoryWithId,
  ProductWithId,
  SizingTableWithId,
} from "@/firebase/schemas/productsSchemas";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import { Order } from "@/firebase/schemas/ordersSchemas";
import { SalesChannel } from "@/lib/constants";
import { syncOffersAvailabilityInternal } from "./availability";
import { requireUser } from "../auth/session";
import {
  appendPriceHistoryForChangedChannels,
  buildInitialPriceHistory,
} from "@/helpers/prices";
import { invalidateSearchIndexCache } from "@/lib/search/indexCache";

export const createOffer = async function (newOffer: Partial<Offer>) {
  await verifyUser(["ADMIN", "VERIFIED"]);

  OfferSchema.partial().parse(newOffer);

  if (newOffer?.SKU) {
    const existingOfferQuery = await adminDB
      .collection("offers")
      .where("SKU", "==", newOffer.SKU)
      .limit(1)
      .get();

    if (!existingOfferQuery.empty) {
      return existingOfferQuery.docs[0].id;
    }
  }

  const offerRef = adminDB.collection("offers").doc();
  const offerToSave: Partial<Offer> = {
    ...newOffer,
    id: offerRef.id,
  };

  if (newOffer.sellingPrices && !newOffer.priceHistory) {
    offerToSave.priceHistory = buildInitialPriceHistory(newOffer.sellingPrices);
  }

  await offerRef.set(offerToSave);
  await invalidateSearchIndexCache();

  return offerRef.id;
};

export const updateOffer = async function (
  id: string,
  updateData: Partial<Offer>,
) {
  await verifyUser(["ADMIN", "VERIFIED"]);

  OfferSchema.partial().parse(updateData);
  const offerRef = adminDB.collection("offers").doc(id);
  const offerDoc = await offerRef.get();
  if (!offerDoc.exists) {
    throw new Error("Oferta nie istnieje.");
  }

  const currentOffer = offerDoc.data() as Offer | undefined;
  const dataToUpdate: Partial<Offer> = { ...updateData };

  if (currentOffer && updateData.sellingPrices) {
    const nextPriceHistory = appendPriceHistoryForChangedChannels(
      currentOffer,
      updateData.sellingPrices,
    );
    if (nextPriceHistory) {
      dataToUpdate.priceHistory = nextPriceHistory;
    }
  }

  await offerRef.update(dataToUpdate);
  await invalidateSearchIndexCache();

  const productId =
    typeof currentOffer?.productId === "string" && currentOffer.productId.trim()
      ? currentOffer.productId
      : null;

  if (productId) {
    revalidatePath(`/product/${productId}`);
  } else {
    // Legacy: strona produktu jest pod ID oferty
    revalidatePath(`/product/${id}`);
  }
};

export const getPostOfferBody = async ({
  formDataWithoutTitlesAndEAN,
  productData,
  oldOfferData,
  sizingTable,
}: {
  formDataWithoutTitlesAndEAN: Omit<
    PostOfferFormValues,
    "title" | "EAN" | "addToMerchantCenter" | "merchantCenterTitle"
  >;
  productData: ProductWithId;
  oldOfferData: OfferWithId;
  sizingTable: SizingTableWithId;
}): Promise<Omit<PostOfferBody, "colorVariant" | "images" | "SKU">> => {
  await requireUser(["ADMIN", "VERIFIED"]);

  const { data: category } = await getDocumentFromAdminDB<CategoryWithId>(
    "categories",
    productData.categoryId as string,
  );

  const allegroCategoryId = category?.allegroCategoryId as string;

  return {
    offer: {
      ...oldOfferData,
      ...formDataWithoutTitlesAndEAN,
    },
    product: productData,
    allegroCategoryId,
    sizingTable,
  };
};

export const syncOffersAvailability = async function (
  orderItems: Order["lineItems"],
  salesChannel: SalesChannel,
  eventType: "order" | "return",
) {
  await requireUser(["ADMIN", "VERIFIED"]);
  await syncOffersAvailabilityInternal(orderItems, salesChannel, eventType);
};
