import "server-only";

import { google } from "googleapis";
import { toBase64UrlNoPadding } from "@/lib/encoding";
import { getGmcEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import { createGmcAuth } from "./auth";
import type {
  MerchantCenterAvailability,
  MerchantCenterFootwearProduct,
} from "./schemas";

const CONTENT_LANGUAGE: MerchantCenterFootwearProduct["contentLanguage"] = "pl";
const FEED_LABEL: MerchantCenterFootwearProduct["feedLabel"] = "PL";
const REQUEST_OPTIONS = { timeout: 60_000 };

export function getGmcDataSourceName(): string {
  const { GOOGLE_MERCHANT_ID, GOOGLE_MERCHANT_DATASOURCE: dataSource } =
    getGmcEnv();
  if (dataSource.includes("/")) return dataSource;
  return `accounts/${GOOGLE_MERCHANT_ID}/dataSources/${dataSource}`;
}

export function getGmcProductInputName(offerId: string): string {
  const encodedId = toBase64UrlNoPadding(
    `${CONTENT_LANGUAGE}~${FEED_LABEL}~${offerId}`,
  );
  return `accounts/${getGmcEnv().GOOGLE_MERCHANT_ID}/productInputs/${encodedId}`;
}

/** Creates the product or replaces the one with the same `offerId`. An aborted `signal` sends nothing more. */
export async function insertGmcProduct(
  product: MerchantCenterFootwearProduct,
  signal?: AbortSignal,
) {
  return send(() =>
    google.merchantapi("products_v1").accounts.productInputs.insert(
      {
        auth: createGmcAuth(),
        parent: `accounts/${getGmcEnv().GOOGLE_MERCHANT_ID}`,
        dataSource: getGmcDataSourceName(),
        requestBody: product,
      },
      signal ? withSignal(signal) : REQUEST_OPTIONS,
    ),
  );
}

/** `offerId` is the Merchant Center one: `{SKU}r{size}`. An aborted `signal` sends nothing more. */
export async function patchGmcAvailability(
  offerId: string,
  availability: MerchantCenterAvailability,
  signal?: AbortSignal,
) {
  return send(() => {
    const name = getGmcProductInputName(offerId);
    return google.merchantapi("products_v1").accounts.productInputs.patch(
      {
        auth: createGmcAuth(),
        name,
        dataSource: getGmcDataSourceName(),
        updateMask: "productAttributes.availability",
        requestBody: {
          name,
          offerId,
          contentLanguage: CONTENT_LANGUAGE,
          feedLabel: FEED_LABEL,
          productAttributes: { availability },
        },
      },
      signal ? withSignal(signal) : REQUEST_OPTIONS,
    );
  });
}

/**
 * The google client cannot be given a signal directly, when it aborts while the token is fetched:
 * - with `timeout` beside it, gaxios drops the aborted signal and sends the request, so both are one signal here,
 * - its default node-fetch then throws an error that nobody can catch and the server stops; the built-in fetch does not.
 */
const withSignal = (signal: AbortSignal) => ({
  signal: AbortSignal.any([
    signal,
    AbortSignal.timeout(REQUEST_OPTIONS.timeout),
  ]),
  fetchImplementation: fetch,
});

async function send<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    throw new AppError(
      "EXTERNAL",
      `Google Merchant Center: ${error instanceof Error ? error.message : "nieznany błąd"}`,
    );
  }
}
