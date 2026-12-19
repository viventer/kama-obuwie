import "server-only";

import { z } from "zod";
import { getAllegroEnv } from "@/server/env";
import { allegroRequest } from "./client";
import { allegroTokenState } from "./tokenCache";

/** The 10-day highlight. Its cycle is `PT240H`. */
export const HIGHLIGHT_PACKAGE_ID = "emphasized10d";

/** Every field is optional in the Allegro specification; a package without an id is no package. */
const PackageSchema = z
  .object({
    id: z.string().nullish(),
    validFrom: z.string().nullish(),
    validTo: z.string().nullish(),
    nextCycleDate: z.string().nullish(),
  })
  .nullish()
  .transform((value) =>
    value?.id
      ? {
          id: value.id,
          validFrom: value.validFrom ?? null,
          validTo: value.validTo ?? null,
          nextCycleDate: value.nextCycleDate ?? null,
        }
      : null,
  );

const PromoOptionsSchema = z
  .object({
    offerId: z.string(),
    basePackage: PackageSchema,
    pendingChanges: z.object({ basePackage: PackageSchema }).nullish(),
  })
  .transform(({ offerId, basePackage, pendingChanges }) => ({
    offerId,
    /** The package that runs now, whoever switched it on. */
    basePackage,
    /** A package that replaces the running one at the end of its cycle. */
    pendingPackage: pendingChanges?.basePackage ?? null,
  }));
export type PromoOptions = z.output<typeof PromoOptionsSchema>;

/**
 * The whole confirmation that a highlight ends without a renewal. The dates alone are not enough: a package that waits
 * for its turn is paid for later.
 */
export function endsWithoutRenewal(options: PromoOptions | null): boolean {
  const base = options?.basePackage;
  return (
    base?.id === HIGHLIGHT_PACKAGE_ID &&
    base.validTo !== null &&
    base.nextCycleDate === null &&
    options?.pendingPackage === null
  );
}

export async function getPromoOptions(
  offerId: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<PromoOptions> {
  return PromoOptionsSchema.parse(
    await allegroRequest({
      path: `/sale/offers/${offerId}/promo-options`,
      errorMessage: "Nie udało się sprawdzić wyróżnienia",
      timeoutMs,
      signal,
    }),
  );
}

const PAGE_SIZE = 5000;

/** Ids of the offers on which any base package runs or waits. One request while the list fits one page. */
export async function getHighlightedOfferIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = z
      .object({
        promoOptions: z.array(PromoOptionsSchema),
        totalCount: z.number(),
      })
      .parse(
        await allegroRequest({
          path: "/sale/offers/promo-options",
          query: { limit: PAGE_SIZE, offset },
          errorMessage: "Nie udało się sprawdzić wyróżnień",
        }),
      );
    for (const { offerId, basePackage, pendingPackage } of page.promoOptions) {
      if (basePackage || pendingPackage) ids.add(offerId);
    }
    if (offset + PAGE_SIZE >= page.totalCount) return ids;
  }
}

/** Which of these offers (at most 1000) are active. */
export async function getActiveOfferIds(
  offerIds: string[],
  timeoutMs?: number,
): Promise<Set<string>> {
  // `allegroRequest` takes one value per query name, so the repeated `offer.id` is a part of the path.
  const query = new URLSearchParams([
    ...offerIds.map((id) => ["offer.id", id]),
    ["publication.status", "ACTIVE"],
    ["limit", "1000"],
  ]);
  const { offers } = z
    .object({ offers: z.array(z.object({ id: z.string() })) })
    .parse(
      await allegroRequest({
        path: `/sale/offers?${query}`,
        errorMessage: "Nie udało się sprawdzić ofert",
        timeoutMs,
      }),
    );
  return new Set(offers.map(({ id }) => id));
}

async function modify(
  offerId: string,
  modificationType: "CHANGE" | "REMOVE_WITH_END_OF_CYCLE",
  errorMessage: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<PromoOptions> {
  return PromoOptionsSchema.parse(
    await allegroRequest({
      method: "POST",
      path: `/sale/offers/${offerId}/promo-options-modification`,
      body: {
        modifications: [
          {
            modificationType,
            packageType: "BASE",
            packageId: HIGHLIGHT_PACKAGE_ID,
          },
        ],
      },
      errorMessage,
      timeoutMs,
      signal,
    }),
  );
}

/**
 * PAID. Switches the highlight on WITH a renewal, also when the renewal was already switched off, so
 * `switchRenewalOff` must follow every call. Never call it on an offer that has a package.
 */
export function switchHighlightOn(
  offerId: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<PromoOptions> {
  return modify(
    offerId,
    "CHANGE",
    "Allegro odrzuciło wyróżnienie",
    timeoutMs,
    signal,
  );
}

/**
 * The highlight ends with its paid cycle. Safe to repeat. On an offer without a package it changes nothing, but the
 * offer then looks like one that was highlighted before.
 */
export function switchRenewalOff(
  offerId: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<PromoOptions> {
  return modify(
    offerId,
    "REMOVE_WITH_END_OF_CYCLE",
    "Allegro nie wyłączyło odnowienia",
    timeoutMs,
    signal,
  );
}

/** `REFRESH_BUFFER` of auth.ts (60 s) and 10 s of spare time. */
const TOKEN_MARGIN_MS = 70_000;

/**
 * Whether a request sent in this very moment uses the token from memory. `allegroRequest` reads that token before its
 * first `await`, so after `true` nothing stands between the caller and the request. A token closer to its end would be
 * refreshed first, and that wait has no limit.
 */
export function hasTokenInMemory(timeoutMs: number): boolean {
  const token = allegroTokenState.tokens;
  return (
    token !== null &&
    token.expiresAt * 1000 - Date.now() > TOKEN_MARGIN_MS + timeoutMs
  );
}

/** The page of an offer on Allegro or on its sandbox. */
export const allegroOfferUrl = (offerId: string): string =>
  `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_BASE_URL}/oferta/${offerId}`;
