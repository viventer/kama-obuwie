import "server-only";

import type { LegacyProduct } from "@/modules/catalog/legacy-schemas";
import type {
  CategoryWithId,
  ProductParameters,
} from "@/modules/catalog/schemas";
import { createSizingTable } from "@/modules/catalog/server/sizingTables";
import { adminDB } from "@/server/firebase";
import { normalizeAllegroParamName } from "../../allegroOffers";
import type {
  AllegroOffer,
  AllegroOfferDescription,
  AllegroOfferFromListing,
  Offer,
} from "../../schemas";
import {
  legacyProductIdFromSignature,
  type parseSignature,
} from "../../signature";
import { getAllegroOffer } from "../allegro/offers";
import { getResponsibleProducerName } from "../allegro/responsibleProducers";
import { getAllegroSizingTable } from "../allegro/sizingTables";
import { patchOffer } from "../store";
import { transformAllegroSizingTableToSizingTable } from "./sizingTableSyncHelpers";
import { getOfferFromDBBySignature } from "./syncOffersHelpers";

/** An offer without a product gets a legacy product, filled from the Allegro offer. Saved fields win over Allegro. */
export const maybeEnrichLegacyForAl1Signature = async (params: {
  signature: string;
  groupedOffers: AllegroOfferFromListing[];
  representativeOffer: AllegroOfferFromListing;
  representativeSize: string;
  existingOffer: Offer;
  parsed: ReturnType<typeof parseSignature>;
}): Promise<{ existingOffer: Offer | null; legacySizingTableId?: string }> => {
  const {
    signature,
    groupedOffers,
    representativeOffer,
    representativeSize,
    existingOffer,
    parsed,
  } = params;

  try {
    const categoryFromDb = await getCategoryByAllegroCategoryId(
      representativeOffer.category.id,
    );

    if (!categoryFromDb) {
      throw new Error(
        `Nie znaleziono kategorii dla allegroCategoryId: "${representativeOffer.category.id} (najpewniej akcesoria), pomijam wzbogacanie legacyProduct."`,
      );
    }

    const colorVariantName =
      existingOffer.colorVariantName || parsed.colorVariantName;

    const derivedLegacyProductId = legacyProductIdFromSignature(signature);
    if (!derivedLegacyProductId) {
      throw new Error(
        `Brak signature do wyliczenia legacyProductId (AL1): "${signature}"`,
      );
    }

    const legacyProductId =
      existingOffer.legacyProductId || derivedLegacyProductId;

    const legacyRef = adminDB.collection("legacyProducts").doc(legacyProductId);
    const legacyDoc = await legacyRef.get();
    const existingLegacy = (
      legacyDoc.exists ? legacyDoc.data() : null
    ) as LegacyProduct | null;

    let allegroOfferDetails: AllegroOffer | undefined;
    try {
      allegroOfferDetails = await getAllegroOffer(representativeOffer.id);
    } catch (e) {
      console.warn(
        `⚠️  Failed to fetch AL1 template for legacy offer: ${representativeOffer.id}`,
        e,
      );
    }

    let sizingTableId = existingLegacy?.sizingTableId;
    if (!sizingTableId) {
      const allegroSizingTableId = allegroOfferDetails?.sizeTable?.id;
      if (allegroSizingTableId) {
        try {
          const allegroTable =
            await getAllegroSizingTable(allegroSizingTableId);

          if (allegroTable) {
            const existingSizingTable = await adminDB
              .collection("sizingTables")
              .where("allegroId", "==", allegroSizingTableId)
              .limit(1)
              .get();

            if (!existingSizingTable.empty) {
              // usunięcie starej (niepoprawnej) tabeli jeśli istnieje
              sizingTableId = existingSizingTable.docs[0].id;
            } else {
              const sizingTable = transformAllegroSizingTableToSizingTable({
                ...allegroTable,
                id: allegroSizingTableId,
              });

              sizingTableId = await createSizingTable(sizingTable);
            }
          }
        } catch (e) {
          console.warn(
            `⚠️  Failed to fetch/save sizing table for legacy offer (sizeTable.id=${allegroSizingTableId})`,
            e,
          );
        }
      }
    }

    const legacySizingTableId = sizingTableId || existingLegacy?.sizingTableId;

    const offerImages: string[] = Array.isArray(allegroOfferDetails?.images)
      ? allegroOfferDetails!.images
      : [];
    const productSetImages: string[] = Array.isArray(
      allegroOfferDetails?.productSet?.[0]?.product?.images,
    )
      ? allegroOfferDetails!.productSet[0]!.product.images
      : [];

    const imagesFromAllegro =
      offerImages.length > 0 ? offerImages : productSetImages;

    const derivedAllegroDescription = normalizeLegacyAllegroDescription(
      allegroOfferDetails?.description,
    );

    const responsibleProducerRef = allegroOfferDetails?.productSet?.[0]
      ?.responsibleProducer as { id?: unknown; name?: unknown } | undefined;
    const responsibleProducerIdFromAllegro =
      typeof responsibleProducerRef?.id === "string"
        ? responsibleProducerRef.id
        : undefined;
    const responsibleProducerNameFromAllegro =
      typeof responsibleProducerRef?.name === "string"
        ? responsibleProducerRef.name
        : undefined;

    let derivedResponsibleProducerName: string | undefined =
      responsibleProducerNameFromAllegro;

    if (!derivedResponsibleProducerName && responsibleProducerIdFromAllegro) {
      try {
        derivedResponsibleProducerName = await getResponsibleProducerName(
          responsibleProducerIdFromAllegro,
        );
      } catch (e) {
        console.warn(
          `⚠️  Failed to resolve responsibleProducer name (id=${responsibleProducerIdFromAllegro})`,
          e,
        );
      }
    }

    const derivedParameters = allegroProductParametersToProductParameters(
      allegroOfferDetails?.productSet?.[0]?.product?.parameters,
    );

    const mergedLegacyParameters: ProductParameters | undefined =
      derivedParameters || existingLegacy?.parameters
        ? ({
            required: existingLegacy?.parameters?.required || {},
            optional: {
              ...(derivedParameters?.optional || {}),
              ...(existingLegacy?.parameters?.optional || {}),
            },
          } as ProductParameters)
        : undefined;

    const sanitizedLegacyParameters =
      removeDynamicSizeAndInsoleFromProductParameters(mergedLegacyParameters);

    const nextImagesUrls = {
      ...(existingLegacy?.imagesUrls || {}),
      ...(colorVariantName
        ? {
            [colorVariantName]: Array.from(
              new Set(
                [
                  ...(existingLegacy?.imagesUrls?.[colorVariantName] || []),
                  representativeOffer.primaryImage.url,
                  ...imagesFromAllegro,
                ].filter(
                  (x): x is string => typeof x === "string" && x.length > 0,
                ),
              ),
            ),
          }
        : {}),
    };

    const nowIso = new Date().toISOString();

    const nextLegacyProduct: LegacyProduct = {
      ...(existingLegacy || {}),
      signature: existingLegacy?.signature || signature,
      rootCategory:
        existingLegacy?.rootCategory || categoryFromDb?.rootCategory,
      sizingTableId: sizingTableId || existingLegacy?.sizingTableId,
      manufacturerCode:
        existingLegacy?.manufacturerCode || parsed.manufacturerCode,
      colorVariantName:
        existingLegacy?.colorVariantName || parsed.colorVariantName,
      colorVariants:
        existingLegacy?.colorVariants && existingLegacy.colorVariants.length > 0
          ? existingLegacy.colorVariants
          : colorVariantName
            ? [{ color: colorVariantName }]
            : [],
      parameters: sanitizedLegacyParameters,
      categoryId: existingLegacy?.categoryId || categoryFromDb?.id,
      imagesUrls: nextImagesUrls,
      allegroDescription:
        existingLegacy?.allegroDescription || derivedAllegroDescription,
      responsibleProducer:
        existingLegacy?.responsibleProducer || derivedResponsibleProducerName,
      createdAt: existingLegacy?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (parsed.brand) {
      nextLegacyProduct.brand = parsed.brand;
    }

    await legacyRef.set(nextLegacyProduct, { merge: true });

    await patchOffer(existingOffer.id as string, {
      colorVariantName,
      legacyProductId,
    });

    const refreshed = await getOfferFromDBBySignature(signature);
    return { existingOffer: refreshed, legacySizingTableId };
  } catch (e) {
    console.warn(
      `⚠️  Failed to enrich legacyProduct for signature: ${signature}`,
      e,
    );
    return { existingOffer, legacySizingTableId: undefined };
  }
};

const getCategoryByAllegroCategoryId = async (
  allegroCategoryId: string,
): Promise<CategoryWithId | null> => {
  const snapshot = await adminDB
    .collection("categories")
    .where("allegroCategoryId", "==", allegroCategoryId)
    .limit(1)
    .get();

  if (snapshot.empty) {
    return null;
  }

  const doc = snapshot.docs[0];
  return {
    ...(doc.data() as Omit<CategoryWithId, "id">),
    id: doc.id,
  } as CategoryWithId;
};

const normalizeLegacyAllegroDescriptionText = (text: string): string => {
  let result = text;

  // Rozmiar zawsze po frazie "rozmiar: "
  result = result.replace(
    /(\brozmiar:\s*)((?:<[^>]+>\s*)*)([0-9]+(?:-[0-9]+)?(?:[.,][0-9]+)?)((?:\s*<\/[^>]+>\s*)*)/gi,
    "$1$2{rozmiar}$4",
  );

  // Długość wkładki po frazie zawierającej "długość wkładki" (np. "długość wkładki wew.")
  result = result.replace(
    /(\bdługość wkładki[^:]*:\s*)((?:<[^>]+>\s*)*)([0-9]+(?:[.,][0-9]+)?)(?:\s*cm)?((?:\s*<\/[^>]+>\s*)*)(?:\s*cm)?/gi,
    "$1$2{długość wkładki}$4",
  );

  return result;
};

const normalizeLegacyAllegroDescription = (
  description: AllegroOfferDescription | undefined,
): AllegroOfferDescription | undefined => {
  if (!description) return undefined;

  return {
    sections: description.sections.map((section) => ({
      items: section.items.map((item) => {
        if (item.type !== "TEXT" || typeof item.content !== "string") {
          return item;
        }
        return {
          ...item,
          content: normalizeLegacyAllegroDescriptionText(item.content),
        };
      }),
    })),
  };
};

/** Size and insole length differ between sizes, so they are added when an offer is published. */
const isSizeParameter = (name: string): boolean => {
  const normalized = normalizeAllegroParamName(name);
  return normalized === "rozmiar" || normalized.includes("dlugosc wkladki");
};

const removeDynamicSizeAndInsoleFromProductParameters = (
  parameters: ProductParameters | undefined,
): ProductParameters | undefined => {
  if (!parameters) return undefined;

  const nextOptional: NonNullable<ProductParameters["optional"]> = {};
  for (const [key, value] of Object.entries(parameters.optional || {})) {
    if (isSizeParameter(key)) continue;
    nextOptional[key] = value as any;
  }

  return {
    required: parameters.required || {},
    optional: nextOptional,
  } as ProductParameters;
};

const allegroProductParametersToProductParameters = (
  allegroParameters:
    | AllegroOffer["productSet"][number]["product"]["parameters"]
    | undefined,
): ProductParameters | undefined => {
  if (!Array.isArray(allegroParameters) || allegroParameters.length === 0) {
    return undefined;
  }

  const optional: NonNullable<ProductParameters["optional"]> = {};

  for (const p of allegroParameters) {
    const name = typeof p?.name === "string" ? p.name.trim() : "";
    if (!name) {
      continue;
    }

    // Te parametry uzupełniamy dopiero podczas wystawiania konkretnej oferty
    // (zależne od rozmiaru), więc nie zapisujemy ich w legacyProduct.parameters.
    if (isSizeParameter(name)) {
      continue;
    }

    const values = Array.isArray(p?.values) ? p.values : [];
    if (values.length === 0) {
      continue;
    }

    const singleOrArray =
      values.length === 1
        ? values[0]
        : (() => {
            const allStrings = values.every((v) => typeof v === "string");
            const allNumbers = values.every((v) => typeof v === "number");
            if (allStrings) return values as string[];
            if (allNumbers) return values as number[];
            // ProductParameters (ParamValueSchema) nie wspiera tablic booleanów ani mieszanek,
            // więc w takich przypadkach zapisujemy jako stringi.
            return values.map((v) => String(v));
          })();

    optional[name] = singleOrArray as any;
  }

  return {
    required: {},
    optional,
  } as ProductParameters;
};
