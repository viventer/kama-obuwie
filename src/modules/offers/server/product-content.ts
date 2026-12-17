import "server-only";

import { getVariant, getVariantImages } from "@/modules/catalog/colorVariants";
import type {
  ColorVariant,
  Description,
  EditedPhoto,
  ProductWithId,
} from "@/modules/catalog/schemas";
import {
  getProductParametersNames,
  requireProduct,
} from "@/modules/catalog/server/queries";
import {
  deleteUnusedPhotos,
  updateProduct,
} from "@/modules/catalog/server/service";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import type {
  SavedWithWarnings,
  SaveProductDescription,
  SaveProductParameters,
  SaveProductPhotos,
} from "../action-schemas";
import type { OfferWithId } from "../schemas";
import {
  type AllegroOfferPatch,
  getAllegroOffer,
  patchAllegroOffer,
} from "./allegro/offers";
import {
  formatAllegroProductParameters,
  mergeAllegroParameters,
} from "./allegro/parameters";
import {
  buildSizeDescription,
  findInsoleLength,
  withChoosingSizeImage,
} from "./allegro/productContent";
import { getAiImages } from "./allegro/productOffer";
import { readSizingTable } from "./allegro/sizeOffers";
import { reportFailure } from "./failure";
import { patchOffer } from "./store";

// Photos, description and parameters of a product. When the product is already on sale, its Allegro offers are changed
// first and the product is saved after them, also when some of the offers failed.

/**
 * The photos from a form that may have been opened before a new color of the model was published, with the photos of
 * the colors that the form does not know.
 */
async function withNewColors(
  actor: Actor,
  productId: string,
  photos: EditedPhoto[],
): Promise<EditedPhoto[]> {
  const { editedPhotos = [] } = await requireProduct(actor, productId);
  const known = new Set(photos.map((photo) => photo.colorVariantName ?? ""));
  return [
    ...photos,
    ...editedPhotos.filter(
      ({ colorVariantName }) => !known.has(colorVariantName ?? ""),
    ),
  ];
}

export async function saveProductPhotos(
  actor: Actor,
  { productId, ...input }: SaveProductPhotos,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const product = await requireProduct(actor, productId);

  const warnings: string[] = [];
  if (input.kind === "edited-photos" && product.creationStage === "done") {
    const { photos } = input;
    if (photos.length < (product.editedPhotos?.length ?? 0)) {
      throw new AppError(
        "INVALID",
        "Nowa liczba zdjęć nie może być mniejsza niż poprzednia",
      );
    }
    warnings.push(
      ...(await updatePublished(product, (variant) =>
        updateVariantPhotos(product, photos, variant),
      )),
    );
  }

  await updateProduct(
    actor,
    productId,
    input.kind === "raw-photos"
      ? { rawPhotos: input.photos }
      : {
          editedPhotos:
            product.creationStage === "done"
              ? await withNewColors(actor, productId, input.photos)
              : input.photos,
        },
  );
  try {
    await deleteUnusedPhotos(actor, productId, input.kind);
  } catch (error) {
    const reason = reportFailure("offers.unusedPhotos", error, productId);
    warnings.push(`Nie usunięto nieużywanych zdjęć: ${reason}`);
  }
  return { warnings };
}

export async function saveProductDescription(
  actor: Actor,
  { productId, description, photos: sent }: SaveProductDescription,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const product = await requireProduct(actor, productId);
  const photos = await withNewColors(actor, productId, sent);

  const warnings =
    product.creationStage === "done"
      ? await updatePublished(product, async (variant) => {
          const images = requireImages(photos, variant.name);
          const describe = await describeSizes(
            product,
            description,
            images,
            variant,
          );
          return patchSizes(variant, async (size) => ({
            description: await describe(size),
          }));
        })
      : [];

  await updateProduct(actor, productId, {
    description,
    editedPhotos: await withNewColors(actor, productId, photos),
  });
  return { warnings };
}

export async function saveProductParameters(
  actor: Actor,
  { productId, product: input }: SaveProductParameters,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  // The form sends back the stage and the colors it was opened with. A publication in the background may have put the
  // model or a new color in the shop since, and the old ones would take it out. Only the publication changes them.
  const {
    creationStage: _openedWith,
    colorVariants: _openedWithColors,
    ...changes
  } = input;
  const product = await requireProduct(actor, productId);
  const { data: category } = await getDocumentFromAdminDB<{
    allegroCategoryId?: string;
  }>("categories", changes.categoryId || product.categoryId || "-");

  const warnings =
    product.creationStage === "done" && category?.allegroCategoryId
      ? await updatePublishedParameters(
          product,
          changes,
          category.allegroCategoryId,
        )
      : [];

  await updateProduct(actor, productId, withoutUndefined(changes));
  return { warnings };
}

type PublishedVariant = {
  name: string;
  colorVariant: ColorVariant;
  offer: OfferWithId;
};

async function updatePublishedParameters(
  product: ProductWithId,
  { parameters }: SaveProductParameters["product"],
  allegroCategoryId: string,
): Promise<string[]> {
  let names: string[];
  try {
    names = await getProductParametersNames(allegroCategoryId);
  } catch (error) {
    return [describeFailure("parametry kategorii", error, product.id)];
  }
  const next = formatAllegroProductParameters(parameters ?? {}, names);

  return updatePublished(product, (variant) =>
    patchSizes(variant, async (_size, allegroId) => {
      const [item] = (await getAllegroOffer(allegroId)).productSet;
      // Allegro returns `publication` but refuses it in a request.
      const { publication: _publication, ...allegroProduct } =
        item.product as typeof item.product & { publication?: unknown };
      return {
        productSet: [
          {
            ...item,
            product: {
              ...allegroProduct,
              parameters: mergeAllegroParameters(
                allegroProduct.parameters,
                next,
              ),
            },
          },
        ],
      };
    }),
  );
}

async function updateVariantPhotos(
  product: ProductWithId,
  photos: EditedPhoto[],
  variant: PublishedVariant,
): Promise<string[]> {
  const images = requireImages(photos, variant.name);
  await patchOffer(variant.offer.id, { thumbnail: images[0] });

  const aiImages = getAiImages(photos, variant.name);
  const describe = await describeSizes(
    product,
    product.description ?? [],
    images,
    variant,
  );
  return patchSizes(variant, async (size) => ({
    images,
    ...(aiImages.length > 0
      ? { aiCoCreatedContent: { images: aiImages } }
      : {}),
    description: await describe(size),
  }));
}

/** Runs the update for the offer of every color variant and collects the warnings. */
async function updatePublished(
  product: ProductWithId,
  update: (variant: PublishedVariant) => Promise<string[]>,
): Promise<string[]> {
  const SKUs = Object.entries(product.SKU ?? {});
  if (SKUs.length === 0) return ["Brak danych SKU dla produktu"];

  const warnings: string[] = [];
  for (const [name, SKU] of SKUs) {
    try {
      const offers = await getDocumentsFromAdminDB<OfferWithId>(
        "offers",
        (ref) => ref.where("SKU", "==", SKU).limit(1),
      );
      if (offers.length === 0) {
        warnings.push(`Nie znaleziono oferty dla SKU: ${SKU}`);
        continue;
      }
      const colorVariant = getVariant(product, name);
      if (!colorVariant || !offers[0].allegroOffersIds) continue;
      warnings.push(
        ...(await update({ name, colorVariant, offer: offers[0] })),
      );
    } catch (error) {
      warnings.push(describeFailure(name, error, product.id));
    }
  }
  return warnings;
}

/** Patches the Allegro offers of all sizes in parallel. */
async function patchSizes(
  { name, offer }: PublishedVariant,
  getPatch: (size: string, allegroId: string) => Promise<AllegroOfferPatch>,
): Promise<string[]> {
  const results = await Promise.all(
    Object.entries(offer.allegroOffersIds?.AL1 ?? {}).map(
      async ([size, allegroId]) => {
        try {
          await patchAllegroOffer(allegroId, await getPatch(size, allegroId));
        } catch (error) {
          return describeFailure(`${name}, rozmiar ${size}`, error, offer.id);
        }
      },
    ),
  );
  return results.filter((result) => result !== undefined);
}

async function describeSizes(
  product: ProductWithId,
  description: Description,
  images: string[],
  { colorVariant, offer }: PublishedVariant,
) {
  const sizingTable = await readSizingTable(product.sizingTableId);
  return async (size: string) => {
    const insoleLength = findInsoleLength(sizingTable, size);
    if (!insoleLength) {
      throw new AppError(
        "CONFLICT",
        `Brak długości wkładki dla rozmiaru ${size} w tabeli rozmiarów`,
      );
    }
    return buildSizeDescription({
      product,
      description,
      offerTitle: offer.title,
      colorVariant,
      images,
      insoleLength,
      insoleLengths: sizingTable.insoleLengths,
    });
  };
}

function requireImages(photos: EditedPhoto[], name: string): string[] {
  const images = getVariantImages(photos, name);
  if (images.length === 0) {
    throw new AppError(
      "CONFLICT",
      `Brak zdjęć dla wariantu kolorystycznego: ${name}`,
    );
  }
  return withChoosingSizeImage(images);
}

function describeFailure(
  what: string,
  error: unknown,
  documentId: string,
): string {
  return `${what} (Allegro): ${reportFailure("offers.productContent", error, documentId)}`;
}

/** Firestore refuses `undefined`. */
function withoutUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
