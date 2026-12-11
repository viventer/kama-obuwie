"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createAction } from "@/server/action";
import { requireUser } from "@/server/auth/guards";
import {
  getImagesUrls as getImagesUrlsInternal,
  getImageUrl as getImageUrlInternal,
} from "@/server/storage-urls";
import { LegacyProductSchema } from "./legacy-schemas";
import {
  CategorySchema,
  CategoryUpdateDataSchema,
  ProductCreationStageSchema,
  ProductPartialSchema,
  RootCategoryValues,
  SizingTableSchema,
} from "./schemas";
import { getAllegroCategories } from "./server/allegroCategories";
import { getProductParameters } from "./server/allegroProducts";
import {
  createPhotosArchive,
  deleteImage,
  deleteRawPhoto,
  deleteUnusedPhotos,
  uploadImage,
} from "./server/files";
import { listProducts } from "./server/queries";
import {
  createCategory,
  createProduct,
  createSizingTable,
  deleteCategory,
  deleteProduct,
  deleteSizingTable,
  saveSizingTable,
  updateCategory,
  updateLegacyProduct,
  updateProduct,
} from "./server/service";
import { generateUniqueSKU as generateUniqueSKUInternal } from "./server/skuInternal";

const IdSchema = z.object({ id: z.string().min(1) });

export const createProductAction = createAction(
  "catalog.createProduct",
  ProductPartialSchema,
  async (actor, product) => ({ id: await createProduct(actor, product) }),
);

export const updateProductAction = createAction(
  "catalog.updateProduct",
  IdSchema.extend({ data: ProductPartialSchema }),
  async (actor, { id, data }) => updateProduct(actor, id, data),
);

/** Moves a product to another step of the creation flow, from the lists of that flow. */
export const moveProductStageAction = createAction(
  "catalog.moveProductStage",
  IdSchema.extend({ stage: ProductCreationStageSchema }),
  async (actor, { id, stage }) => {
    await updateProduct(actor, id, { creationStage: stage });
    refresh();
  },
);

export const updateLegacyProductAction = createAction(
  "catalog.updateLegacyProduct",
  IdSchema.extend({ data: LegacyProductSchema }),
  async (actor, { id, data }) => {
    await updateLegacyProduct(actor, id, data);
    refresh();
  },
);

export const deleteProductAction = createAction(
  "catalog.deleteProduct",
  IdSchema,
  async (actor, { id }) => {
    await deleteProduct(actor, id);
    refresh();
  },
);

export const createCategoryAction = createAction(
  "catalog.createCategory",
  CategorySchema,
  async (actor, category) => ({ id: await createCategory(actor, category) }),
);

export const updateCategoryAction = createAction(
  "catalog.updateCategory",
  IdSchema.extend({ data: CategoryUpdateDataSchema }),
  async (actor, { id, data }) => updateCategory(actor, id, data),
);

export const deleteCategoryAction = createAction(
  "catalog.deleteCategory",
  IdSchema,
  async (actor, { id }) => {
    await deleteCategory(actor, id);
    refresh();
  },
);

export const createSizingTableAction = createAction(
  "catalog.createSizingTable",
  SizingTableSchema,
  async (actor, table) => ({ id: await createSizingTable(actor, table) }),
);

/** Saves the table, then sends it to Allegro. A failed Allegro step comes back as a warning. */
export const saveSizingTableAction = createAction(
  "catalog.saveSizingTable",
  IdSchema.extend({ data: SizingTableSchema }),
  async (actor, { id, data }) => saveSizingTable(actor, id, data),
);

export const deleteSizingTableAction = createAction(
  "catalog.deleteSizingTable",
  IdSchema,
  async (actor, { id }) => {
    await deleteSizingTable(actor, id);
    refresh();
  },
);

/** The leaf categories of a root category. The category form asks again when the root category changes. */
export const getAllegroCategoriesAction = createAction(
  "catalog.getAllegroCategories",
  z.object({ rootCategory: z.enum(RootCategoryValues) }),
  async (_actor, { rootCategory }) => getAllegroCategories(rootCategory),
);

/** The product parameters of an Allegro category. The parameters form asks again when the category changes. */
export const getAllegroParametersAction = createAction(
  "catalog.getAllegroParameters",
  z.object({ allegroCategoryId: z.string().min(1) }),
  async (_actor, { allegroCategoryId }) =>
    getProductParameters(allegroCategoryId),
);

/** Finished products of a type, for copying a description. */
export const listProductsForDescriptionImportAction = createAction(
  "catalog.listProductsForDescriptionImport",
  z.object({ type: z.enum(["obuwie", "akcesoria"]) }),
  async (actor, { type }) =>
    listProducts(actor, {
      stages: ["postOffer", "done"],
      type,
    }),
);

export const createPhotosArchiveAction = createAction(
  "catalog.createPhotosArchive",
  z.object({ folderPath: z.string().min(1), downloadName: z.string() }),
  async (actor, { folderPath, downloadName }) =>
    createPhotosArchive(actor, folderPath, downloadName),
);

export const deleteRawPhotoAction = createAction(
  "catalog.deleteRawPhoto",
  z.object({ filePath: z.string().min(1), productId: z.string().min(1) }),
  async (actor, { filePath, productId }) => {
    await deleteRawPhoto(actor, filePath, productId);
  },
);

// The functions below keep the signature the shared uploaders and the offer forms call, and throw instead of returning
// a result. They move to `createAction` together with those callers.

export async function getImageUrl(filePath: string): Promise<string | null> {
  await requireUser();
  return getImageUrlInternal(filePath);
}

export async function getImagesUrls(
  filePaths: string[],
): Promise<string[] | null> {
  await requireUser();
  return getImagesUrlsInternal(filePaths);
}

export async function uploadImageToStorage(
  base64: string,
  filePath: string,
  contentType: string,
): Promise<string> {
  return uploadImage(await requireUser(), base64, filePath, contentType);
}

export async function deleteImageFromStorage(filePath: string): Promise<void> {
  await deleteImage(await requireUser(), filePath);
}

export async function deleteUnusedPhotosFromStorage(
  productId: string,
  folder: "raw-photos" | "edited-photos",
): Promise<void> {
  await deleteUnusedPhotos(await requireUser(), productId, folder);
}

export async function generateUniqueSKU(maxAttempts = 100): Promise<string> {
  await requireUser();
  return generateUniqueSKUInternal(maxAttempts);
}
