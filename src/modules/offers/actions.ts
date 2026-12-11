"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createAction } from "@/server/action";
import {
  AddOfferToGmcSchema,
  ChangeAvailabilitySchema,
  ChangePricesSchema,
  ConnectOffersSchema,
  CreateOfferDraftSchema,
  EditOfferSchema,
  PostOfferSchema,
  SaveProductDescriptionSchema,
  SaveProductParametersSchema,
  SaveProductPhotosSchema,
  SetAvailabilitySchema,
} from "./action-schemas";
import {
  changePrices,
  connectOffers,
  disconnectOffer,
  editOffer,
  setAvailability,
} from "./server/edit-offer";
import {
  addToMerchantCenter,
  resetLegacyMerchantCenterFlags,
} from "./server/merchant-center";
import { createOfferDraft, postOffer } from "./server/post-offer";
import {
  saveProductDescription,
  saveProductParameters,
  saveProductPhotos,
} from "./server/product-content";
import { getAllegroSyncStatus } from "./server/queries";
import { changeAvailability } from "./server/service";
import { startAllegroSync } from "./server/sync/startSync";

export const createOfferDraftAction = createAction(
  "offers.createDraft",
  CreateOfferDraftSchema,
  (actor, { productId }) => createOfferDraft(actor, productId),
);

export const postOfferAction = createAction(
  "offers.post",
  PostOfferSchema,
  async (actor, input) => {
    const result = await postOffer(actor, input);
    refresh();
    return result;
  },
);

export const editOfferAction = createAction(
  "offers.edit",
  EditOfferSchema,
  async (actor, input) => {
    const result = await editOffer(actor, input);
    refresh();
    return result;
  },
);

/** "Zmień dostępność": sets the stock of every size of one offer. */
export const setAvailabilityAction = createAction(
  "offers.setAvailability",
  SetAvailabilitySchema,
  async (actor, input) => {
    const result = await setAvailability(actor, input);
    refresh();
    return result;
  },
);

/** Changes the stock by the sold or returned items. */
export const changeAvailabilityAction = createAction(
  "offers.changeAvailability",
  ChangeAvailabilitySchema,
  async (actor, input) => {
    const result = await changeAvailability(actor, input);
    refresh();
    return result;
  },
);

export const changePricesAction = createAction(
  "offers.changePrices",
  ChangePricesSchema,
  async (actor, input) => {
    const result = await changePrices(actor, input);
    refresh();
    return result;
  },
);

export const connectOffersAction = createAction(
  "offers.connect",
  ConnectOffersSchema,
  async (actor, input) => {
    await connectOffers(actor, input);
    refresh();
  },
);

export const disconnectOfferAction = createAction(
  "offers.disconnect",
  ConnectOffersSchema,
  async (actor, input) => {
    await disconnectOffer(actor, input);
    refresh();
  },
);

export const addToMerchantCenterAction = createAction(
  "offers.addToMerchantCenter",
  AddOfferToGmcSchema,
  async (actor, input) => {
    await addToMerchantCenter(actor, input);
    refresh();
  },
);

export const resetLegacyMerchantCenterFlagsAction = createAction(
  "offers.resetLegacyMerchantCenterFlags",
  z.void(),
  async (actor) => {
    const result = await resetLegacyMerchantCenterFlags(actor);
    refresh();
    return result;
  },
);

export const saveProductPhotosAction = createAction(
  "offers.saveProductPhotos",
  SaveProductPhotosSchema,
  async (actor, input) => {
    const result = await saveProductPhotos(actor, input);
    refresh();
    return result;
  },
);

export const saveProductDescriptionAction = createAction(
  "offers.saveProductDescription",
  SaveProductDescriptionSchema,
  async (actor, input) => {
    const result = await saveProductDescription(actor, input);
    refresh();
    return result;
  },
);

export const saveProductParametersAction = createAction(
  "offers.saveProductParameters",
  SaveProductParametersSchema,
  async (actor, input) => {
    const result = await saveProductParameters(actor, input);
    refresh();
    return result;
  },
);

export const startAllegroSyncAction = createAction(
  "offers.startAllegroSync",
  z.void(),
  (actor) => startAllegroSync(actor),
);

/** An action and not a query, because the panel asks for it every few seconds. */
export const getAllegroSyncStatusAction = createAction(
  "offers.allegroSyncStatus",
  z.void(),
  (actor) => getAllegroSyncStatus(actor),
);
