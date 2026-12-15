import "server-only";

import { getImageUrl } from "@/lib/image-url";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type {
  AllegroOfferParameters,
  ColorVariant,
  EditedPhoto,
  Product,
  SizingTable,
} from "@/modules/catalog/schemas";
import { safetyInformation } from "@/modules/offers/constants";
import { buildExternalId } from "@/modules/offers/externalId";
import type { AllegroOffer, Offer } from "@/modules/offers/schemas";
import { buildSignature } from "@/modules/offers/signature";
import { getAllegroEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import {
  addMissingAllegroParameters,
  formatAllegroProductParameters,
} from "./parameters";
import {
  buildSizeDescription,
  type InsoleLength,
  withChoosingSizeImage,
} from "./productContent";
import {
  type ResponsibleProducer,
  resolveResponsibleProducerName,
} from "./responsibleProducers";
import { buildSaleTerms } from "./saleTerms";

/** What all the sizes of one color variant share. */
export type VariantSource = {
  offer: Offer;
  SKU: string;
  product: Product;
  colorVariant: ColorVariant;
  sizingTable: SizingTable;
  images: string[];
  allegroCategoryId: string;
  /** Lowercase names of the parameters of the Allegro category. */
  parameterNames: string[];
  producers: ResponsibleProducer[];
};

/** The Allegro offer of one size, created from a product. */
export async function buildProductOffer(
  source: VariantSource,
  insoleLength: InsoleLength,
): Promise<AllegroOffer> {
  const { offer, SKU, product, colorVariant, sizingTable } = source;
  const size = insoleLength.size.toString();
  const producer = product.responsibleProducer?.AL1;
  if (!producer) {
    throw new AppError(
      "CONFLICT",
      "Brak producenta odpowiedzialnego dla kanału AL1.",
    );
  }

  const { delivery, ...terms } = buildSaleTerms(offer);
  const images = withChoosingSizeImage(source.images);
  const colorVariantName = getColorVariantName(colorVariant);
  const aiImages = getAiImages(
    product.editedPhotos ?? [],
    colorVariantName,
  ).filter(({ url }) => images.includes(url));

  return {
    ...terms,
    delivery: { handlingTime: "PT24H", ...delivery },
    images,
    ...(sizingTable.allegroId
      ? { sizeTable: { id: sizingTable.allegroId } }
      : {}),
    description: await buildSizeDescription({
      product,
      description: product.description ?? [],
      offerTitle: offer.title,
      colorVariant,
      images,
      insoleLength,
      insoleLengths: sizingTable.insoleLengths,
    }),
    productSet: [
      buildProductSetItem({
        name: `${offer.title} ${size}`,
        categoryId: source.allegroCategoryId,
        parameters: addMissingAllegroParameters(
          formatAllegroProductParameters(
            product.parameters,
            source.parameterNames,
          ),
          product.rootCategory as string,
          insoleLength,
          colorVariant,
          product.manufacturerCode,
          offer.EAN?.[`r${size}`],
        ),
        images,
        responsibleProducer: resolveResponsibleProducerName(
          producer,
          source.producers,
        ),
      }),
    ],
    stock: {
      available: Number(offer.availability[size]?.value || "0"),
      unit: "PAIR",
    },
    external: {
      id: buildExternalId({
        // The saved one first: the code may have been corrected since the other sizes were published.
        signature: offer.signature || buildSignature(product, colorVariantName),
        SKU,
        size,
      }),
    },
    ...(aiImages.length > 0
      ? { aiCoCreatedContent: { images: aiImages } }
      : {}),
  };
}

export function buildProductSetItem({
  name,
  categoryId,
  parameters,
  images,
  responsibleProducer,
}: {
  name: string;
  categoryId: string;
  parameters: AllegroOfferParameters;
  images: string[];
  responsibleProducer: string;
}): AllegroOffer["productSet"][number] {
  return {
    responsibleProducer: { type: "NAME", name: responsibleProducer },
    safetyInformation: { type: "TEXT", description: safetyInformation },
    responsiblePerson: { name: getAllegroEnv().RESPONSIBLE_PERSON_NAME },
    product: { name, category: { id: categoryId }, parameters, images },
  };
}

/** Pictures of the variant that Allegro has to mark as made with AI. */
export function getAiImages(
  photos: EditedPhoto[],
  colorVariantName: string,
): { url: string }[] {
  return photos
    .filter(
      (photo) =>
        photo.isAiCoCreated && photo.colorVariantName === colorVariantName,
    )
    .map((photo) => ({ url: getImageUrl(photo.filePath) }));
}
