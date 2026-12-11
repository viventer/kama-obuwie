import { google, type merchantapi_accounts_v1 } from "googleapis";
import type { MerchantCenterFootwearProduct } from "@/integrations/gmc/schemas";
import {
  createGoogleMerchantServiceAccountAuth,
  getMerchantApiDataSourceName,
  getMerchantCenterProductInputResourceName,
} from "@/modules/offers/server/merchantCenter/helpers";
import { assertOwnSandboxId } from "./ids";

const DEV_SERVICE_ACCOUNT_PROJECT = "kama-obuwie-ap";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/**
 * The Merchant API host is shared by test and production accounts, so a write is allowed only when
 * the service account belongs to the dev project and the account itself is flagged or named as a test account.
 */
export async function assertGmcTestAccount(): Promise<void> {
  const merchantId = requiredEnv("GOOGLE_MERCHANT_ID");
  const project = requiredEnv("GOOGLE_MERCHANT_CLIENT_EMAIL").match(
    /@([a-z0-9-]+)\.iam\.gserviceaccount\.com$/i,
  )?.[1];
  if (/prod/i.test(merchantId) || project !== DEV_SERVICE_ACCOUNT_PROJECT) {
    throw new Error(
      `GMC write refused: the service account must belong to ${DEV_SERVICE_ACCOUNT_PROJECT}`,
    );
  }
  const { data: account } = await google
    .merchantapi("accounts_v1")
    .accounts.get({
      auth: createGoogleMerchantServiceAccountAuth(),
      name: `accounts/${merchantId}`,
    });
  if (!isTestAccount(account))
    throw new Error("GMC write refused: the account is not a test account");
}

function isTestAccount(
  account: merchantapi_accounts_v1.Schema$Account,
): boolean {
  return (
    account.testAccount === true ||
    /test|sandbox|dev/i.test(account.accountName ?? "")
  );
}

export function sandboxGmcProduct(
  offerId: string,
): MerchantCenterFootwearProduct {
  const link =
    "https://kama-obuwie-dev--kama-obuwie-ap.europe-west4.hosted.app/";
  return {
    offerId,
    contentLanguage: "pl",
    feedLabel: "PL",
    productAttributes: {
      title: "But testowy sandbox",
      description: "Produkt testowy sandboksa. Do usuniecia po tescie.",
      link,
      imageLink: `${link}favicon.ico`,
      availability: "in_stock",
      condition: "new",
      price: { amountMicros: "1000000", currencyCode: "PLN" },
      identifierExists: false,
      googleProductCategory: "187",
      color: "czarny",
      gender: "female",
      ageGroup: "adult",
      size: "38",
      sizeSystem: "EU",
      sizeTypes: ["regular"],
    },
  };
}

/** Deletes only a product this run created. A missing product counts as deleted. */
export async function deleteOwnGmcProduct(offerId: string): Promise<boolean> {
  assertOwnSandboxId(offerId);
  const merchantId = requiredEnv("GOOGLE_MERCHANT_ID");
  try {
    await google.merchantapi("products_v1").accounts.productInputs.delete({
      auth: createGoogleMerchantServiceAccountAuth(),
      name: getMerchantCenterProductInputResourceName({
        merchantId,
        contentLanguage: "pl",
        feedLabel: "PL",
        offerId,
      }),
      dataSource: getMerchantApiDataSourceName(merchantId),
    });
    return true;
  } catch (error) {
    return (
      (error as { response?: { status?: number } }).response?.status === 404
    );
  }
}
