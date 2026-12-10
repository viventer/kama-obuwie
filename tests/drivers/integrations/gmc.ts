import { google, type merchantapi_accounts_v1, type merchantapi_products_v1 } from "googleapis";
import {
  createGoogleMerchantServiceAccountAuth,
  getMerchantApiDataSourceName,
  getMerchantCenterProductInputResourceName,
} from "@/helpers/merchantCenter";
import { assertOwnSandboxPrefix } from "./ids";

/** Jedyny host Merchant API. Konta testowe i produkcyjne dzielą go; rozróżnia je odczyt konta. */
const MERCHANT_HOST = "merchantapi.googleapis.com";
const DEV_SERVICE_ACCOUNT_PROJECT = "kama-obuwie-ap";

type Auth = ReturnType<typeof createGoogleMerchantServiceAccountAuth>;

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Brak ${name}`);
  return value;
}

function serviceAccountProject(email: string): string | null {
  return email.match(/@([a-z0-9-]+)\.iam\.gserviceaccount\.com$/i)?.[1] ?? null;
}

function redact(text: string): string {
  return text
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[private-key]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[jwt]")
    .slice(0, 300);
}

function gmcFailure(error: unknown, what: string): Error {
  const response = (error as { response?: { status?: number; data?: { error?: { message?: string; status?: string } } } }).response;
  const status = response?.status;
  const reason = response?.data?.error?.status;
  const message = response?.data?.error?.message;
  const detail = typeof message === "string" ? redact(message) : "";
  return new Error(`${what}${status ? ` (HTTP ${status})` : ""}${reason ? ` ${reason}` : ""}${detail ? `: ${detail}` : ""}`);
}

function ownPrefix(offerId: string): string {
  const prefix = offerId.match(/^(KT-\d{4}T\d{4}-[0-9a-f]{4}-)/)?.[1];
  if (!prefix || !offerId.startsWith(prefix)) {
    throw new Error("Identyfikator produktu GMC musi zaczynać się od KT-<runId>- tego przebiegu");
  }
  assertOwnSandboxPrefix(prefix);
  return prefix;
}

function productInputName(merchantId: string, offerId: string): string {
  return getMerchantCenterProductInputResourceName({
    merchantId,
    contentLanguage: "pl",
    feedLabel: "PL",
    offerId,
  });
}

async function gmcClients(): Promise<{
  auth: Auth;
  merchantId: string;
  dataSource: string;
  products: merchantapi_products_v1.Merchantapi;
  accounts: merchantapi_accounts_v1.Merchantapi;
}> {
  const merchantId = requiredEnv("GOOGLE_MERCHANT_ID");
  requiredEnv("GOOGLE_MERCHANT_CLIENT_EMAIL");
  requiredEnv("GOOGLE_MERCHANT_PRIVATE_KEY");
  requiredEnv("GOOGLE_MERCHANT_DATASOURCE");
  const auth = createGoogleMerchantServiceAccountAuth();
  return {
    auth,
    merchantId,
    dataSource: getMerchantApiDataSourceName(merchantId),
    products: google.merchantapi("products_v1"),
    accounts: google.merchantapi("accounts_v1"),
  };
}

/**
 * Zapis rusza tylko, gdy odczyt konta nie wygląda na produkcję.
 * Flaga `testAccount` bywa pusta na zwykłym koncie ćwiczebnym; wtedy wystarcza nazwa z test/sandbox/dev
 * i konto serwisowe projektu dev. Identyfikatora konta ani klucza tu nie ma.
 */
export async function assertGmcWritableTestAccount(): Promise<void> {
  const email = requiredEnv("GOOGLE_MERCHANT_CLIENT_EMAIL");
  const merchantId = requiredEnv("GOOGLE_MERCHANT_ID");
  const project = serviceAccountProject(email);
  if (/prod/i.test(merchantId) || (project !== null && /prod/i.test(project))) {
    throw new Error("Zatrzymano zapis GMC: identyfikator konta albo projekt konta serwisowego wygląda na produkcję.");
  }
  if (project !== DEV_SERVICE_ACCOUNT_PROJECT) {
    throw new Error("Zatrzymano zapis GMC: konto serwisowe nie należy do projektu dev kama-obuwie-ap.");
  }

  const { auth, accounts } = await gmcClients();
  let account: merchantapi_accounts_v1.Schema$Account;
  try {
    const response = await accounts.accounts.get({ auth, name: `accounts/${merchantId}` });
    account = response.data;
  } catch (error) {
    throw gmcFailure(error, "Zatrzymano zapis GMC: nie udało się odczytać konta przed zapisem");
  }

  const testAccount = account.testAccount === true;
  const nameLooksTest = /test|sandbox|dev/i.test(account.accountName ?? "");
  if (!testAccount && !nameLooksTest) {
    throw new Error(
      `Zatrzymano zapis GMC przed utworzeniem produktu: host ${MERCHANT_HOST} jest wspólny dla kont testowych i produkcyjnych, a odczyt konta nie ma flagi testAccount i nazwa nie wygląda na konto testowe.`,
    );
  }
}

export async function gmcUpsertOwnProduct(offerId: string): Promise<void> {
  ownPrefix(offerId);
  await assertGmcWritableTestAccount();
  const { auth, merchantId, dataSource, products } = await gmcClients();
  const requestBody: merchantapi_products_v1.Schema$ProductInput = {
    offerId,
    contentLanguage: "pl",
    feedLabel: "PL",
    productAttributes: {
      title: "But testowy sandbox",
      description: "Produkt testowy sandboksa. Do usuniecia po tescie.",
      link: "https://kama-obuwie-dev--kama-obuwie-ap.europe-west4.hosted.app/",
      imageLink: "https://kama-obuwie-dev--kama-obuwie-ap.europe-west4.hosted.app/favicon.ico",
      availability: "in_stock",
      condition: "new",
      price: { amountMicros: "1000000", currencyCode: "PLN" },
      identifierExists: false,
    },
  };

  try {
    const response = await products.accounts.productInputs.insert({
      auth,
      parent: `accounts/${merchantId}`,
      dataSource,
      requestBody,
    });
    if (response.data.offerId !== offerId) {
      throw new Error("Zapis GMC nie zwrócił identyfikatora produktu z tego przebiegu");
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Zapis GMC")) throw error;
    throw gmcFailure(error, "Zapis produktu GMC nie powiódł się");
  }
}

/** Odczyt przetworzonego produktu. Merchant API publikuje go z opóźnieniem, więc jest kilka prób. */
export async function gmcReadOwnOfferId(offerId: string): Promise<string | null> {
  ownPrefix(offerId);
  const { auth, merchantId, products } = await gmcClients();
  const name = productInputName(merchantId, offerId).replace("/productInputs/", "/products/");
  for (let attempt = 0; attempt < 18; attempt += 1) {
    try {
      const response = await products.accounts.products.get({ auth, name });
      return response.data.offerId ?? null;
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status !== 404) throw gmcFailure(error, "Odczyt produktu GMC nie powiódł się");
    }
    if (attempt < 17) await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  return null;
}

export async function gmcDeleteOwnProduct(offerId: string): Promise<{ deleted: boolean; status: number }> {
  ownPrefix(offerId);
  const { auth, merchantId, dataSource, products } = await gmcClients();
  const name = productInputName(merchantId, offerId);
  try {
    const response = await products.accounts.productInputs.delete({ auth, name, dataSource });
    return { deleted: response.status === 200, status: response.status };
  } catch (error) {
    const status = (error as { response?: { status?: number } }).response?.status ?? 0;
    if (status === 404) return { deleted: true, status };
    return { deleted: false, status };
  }
}
