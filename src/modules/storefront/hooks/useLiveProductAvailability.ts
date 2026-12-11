"use client";

import { useEffect, useState } from "react";
import type { PublicOffer } from "@/modules/offers/schemas";

type OffersByVariant = Record<string, PublicOffer>;

const extractOfferFromResponse = (
  payload: unknown,
  fallbackId: string,
): PublicOffer | null => {
  if (!payload || typeof payload !== "object") return null;

  const data = "data" in payload ? payload.data : payload;
  if (!data || typeof data !== "object") return null;

  return { ...(data as PublicOffer), id: fallbackId };
};

/** The baked stock and prices of the page, replaced by the live ones as soon as they arrive. */
export function useLiveProductAvailability(bakedOffersData: OffersByVariant): {
  offersData: OffersByVariant;
} {
  const [offersData, setOffersData] =
    useState<OffersByVariant>(bakedOffersData);

  useEffect(() => {
    let cancelled = false;

    const refresh = async () => {
      const entries = Object.entries(bakedOffersData).filter(([, offer]) =>
        Boolean(offer?.id),
      );
      if (entries.length === 0) return;

      try {
        const results = await Promise.all(
          entries.map(async ([variantName, offer]) => {
            const response = await fetch(`/api/offers/${offer.id}`);
            if (!response.ok) {
              throw new Error(`Offer ${offer.id}: HTTP ${response.status}`);
            }
            const fresh = extractOfferFromResponse(
              await response.json(),
              offer.id,
            );
            return [variantName, fresh ?? offer] as const;
          }),
        );

        if (!cancelled) {
          setOffersData(Object.fromEntries(results));
        }
      } catch (error) {
        console.error("Nie udało się odświeżyć dostępności produktu:", error);
      }
    };

    void refresh();

    return () => {
      cancelled = true;
    };
  }, [bakedOffersData]);

  return { offersData };
}
