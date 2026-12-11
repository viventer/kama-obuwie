import "server-only";

import type { merchantapi_products_v1 } from "googleapis";
import { google } from "googleapis";
import { MerchantCenterFootwearProduct } from "@/firebase/schemas/merchantCenterSchemas";
import { getRequiredEnv } from "@/helpers/env";
import {
  createGoogleMerchantServiceAccountAuth,
  getMerchantApiDataSourceName,
  getMerchantCenterProductInputResourceName,
} from "@/helpers/merchantCenter";

/** No access check: it follows every stock change, also the one made by a guest order. */
export async function changeIndividualSizeMerchantCenterAvailability(
  SKU: string,
  size: string,
  isAvailable: boolean,
) {
  if (!size) {
    throw new Error(`Brak rozmiaru do zmiany dostępności (SKU: ${SKU}).`);
  }

  const merchantId = getRequiredEnv("GOOGLE_MERCHANT_ID");
  const auth = createGoogleMerchantServiceAccountAuth();
  const merchantapi = google.merchantapi("products_v1");
  const dataSource = getMerchantApiDataSourceName(merchantId);

  const contentLanguage: MerchantCenterFootwearProduct["contentLanguage"] =
    "pl";
  const feedLabel: MerchantCenterFootwearProduct["feedLabel"] = "PL";

  const offerId: MerchantCenterFootwearProduct["offerId"] = `${SKU}r${size}`;
  const name = getMerchantCenterProductInputResourceName({
    merchantId,
    contentLanguage,
    feedLabel,
    offerId,
  });

  const nextAvailability: MerchantCenterFootwearProduct["productAttributes"]["availability"] =
    isAvailable ? "in_stock" : "out_of_stock";

  const requestBody: merchantapi_products_v1.Schema$ProductInput = {
    name,
    offerId,
    contentLanguage,
    feedLabel,
    productAttributes: {
      availability: nextAvailability as any,
    },
  };

  return merchantapi.accounts.productInputs.patch({
    auth,
    name,
    dataSource,
    updateMask: "productAttributes.availability",
    requestBody,
  });
}
