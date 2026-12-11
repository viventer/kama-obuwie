import "server-only";

import type { LegacyProduct } from "@/modules/catalog/legacy-schemas";
import type { SizingTable } from "@/modules/catalog/schemas";
import {
  removeDynamicSizeAndInsoleParameters,
  replaceVariablesInAllegroOfferDescription,
} from "@/modules/offers/allegroOffers";
import { buildExternalId } from "@/modules/offers/externalId";
import type { AllegroOffer, Offer } from "@/modules/offers/schemas";
import { parseSignature } from "@/modules/offers/signature";
import { AppError } from "@/server/errors";
import { formatAllegroProductParameters } from "./parameters";
import {
  findInsoleLength,
  formatInsoleLength,
  withChoosingSizeImage,
} from "./productContent";
import { buildProductSetItem } from "./productOffer";
import {
  type ResponsibleProducer,
  resolveResponsibleProducerName,
} from "./responsibleProducers";

function refuse(reason: string): never {
  throw new AppError("CONFLICT", reason);
}

/** The Allegro offer of one size, rebuilt from a legacy product: an offer synced from Allegro has no product. */
export async function buildLegacyOffer({
  offer,
  legacy,
  size,
  sizingTable,
  allegroCategoryId,
  parameterNames,
  producers,
}: {
  offer: Offer;
  legacy: LegacyProduct;
  size: string;
  sizingTable: SizingTable;
  allegroCategoryId: string;
  parameterNames: string[];
  producers: ResponsibleProducer[];
}): Promise<AllegroOffer> {
  const { SKU, signature, sellingPrices, shippingRates } = offer;
  if (!SKU) refuse("Brak SKU w ofercie.");
  if (!signature) refuse("Brak signature w ofercie.");
  if (!legacy.allegroDescription) {
    refuse("Brak allegroDescription w legacyProduct.");
  }
  if (!legacy.responsibleProducer) {
    refuse("Brak responsibleProducer w legacyProduct.");
  }
  if (!sellingPrices?.AL1) refuse("Brak ceny sprzedaży dla kanału AL1.");
  if (!shippingRates?.AL1?.allegroId) {
    refuse("Brak stawek wysyłki dla kanału AL1.");
  }
  if (!offer.impliedWarranty?.AL1) {
    refuse("Brak warunków reklamacji dla kanału AL1.");
  }
  if (!offer.returnPolicy?.AL1) {
    refuse("Brak polityki zwrotów dla kanału AL1.");
  }
  const insole = findInsoleLength(sizingTable, size);
  if (!insole) {
    refuse(
      `Rozmiar ${size} nie istnieje w tabeli rozmiarów legacyProduct (nie można uzupełnić opisu).`,
    );
  }
  const images = await withChoosingSizeImage(getLegacyImages(offer, legacy));

  return {
    description: replaceVariablesInAllegroOfferDescription({
      description: legacy.allegroDescription,
      variableValues: {
        rozmiar: size,
        "długość wkładki": formatInsoleLength(insole.insoleLength),
      },
    }),
    productSet: [
      buildProductSetItem({
        name: `${offer.title} ${size}`.trim(),
        categoryId: allegroCategoryId,
        parameters: [
          ...removeDynamicSizeAndInsoleParameters(
            formatAllegroProductParameters(
              legacy.parameters ?? {},
              parameterNames,
            ),
          ),
          { name: "Rozmiar", values: [size] },
          {
            name:
              legacy.rootCategory === "obuwie dziecięce"
                ? "Długość wkładki wew."
                : "Długość wkładki",
            values: [insole.insoleLength],
          },
        ],
        images,
        responsibleProducer: resolveResponsibleProducerName(
          legacy.responsibleProducer,
          producers,
        ),
      }),
    ],
    sellingMode: { price: { amount: sellingPrices.AL1, currency: "PLN" } },
    delivery: {
      handlingTime: "PT24H",
      shippingRates: { id: shippingRates.AL1.allegroId },
    },
    images,
    afterSalesServices: {
      impliedWarranty: { id: offer.impliedWarranty.AL1 },
      returnPolicy: { id: offer.returnPolicy.AL1 },
      ...(offer.warranty?.AL1 ? { warranty: { id: offer.warranty.AL1 } } : {}),
    },
    stock: {
      available: Number(offer.availability[size]?.value || "0"),
      unit: "PAIR",
    },
    external: { id: buildExternalId({ signature, SKU, size }) },
    ...(sizingTable.allegroId
      ? { sizeTable: { id: sizingTable.allegroId } }
      : {}),
  };
}

function getLegacyImages(offer: Offer, legacy: LegacyProduct): string[] {
  const colorVariantName =
    offer.colorVariantName || parseSignature(offer.signature).colorVariantName;
  if (!colorVariantName) {
    refuse("Brak colorVariantName w ofercie (nie można dobrać zdjęć legacy).");
  }
  const images = legacy.imagesUrls?.[colorVariantName] ?? [];
  if (images.length > 0) return images;
  if (offer.thumbnail) return [offer.thumbnail];
  return refuse(
    "Brak zdjęć do odtworzenia oferty legacy (legacy.imagesUrls ani offer.thumbnail).",
  );
}
