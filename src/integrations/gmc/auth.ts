"use server";

import { google } from "googleapis";
import { createGoogleMerchantServiceAccountAuth } from "@/modules/offers/server/merchantCenter/helpers";
import { getGmcEnv } from "@/server/env";

export async function registerGcpWithMerchant() {
  const merchantId = getGmcEnv().GOOGLE_MERCHANT_ID;
  const auth = createGoogleMerchantServiceAccountAuth();
  const merchantApi = google.merchantapi("accounts_v1");

  try {
    const res = await merchantApi.accounts.developerRegistration.registerGcp({
      auth,
      name: `accounts/${merchantId}/developerRegistration`,
      requestBody: {
        developerEmail: "studio.codebucket@gmail.com",
      },
    });
    console.log("Project successfully registered:", res.data);
    return;
  } catch (err: any) {
    console.error(
      "Failed to register GCP project:",
      err.response?.data || err.message,
    );
    throw err;
  }
}

export async function getExistingGcpRegistration() {
  const auth = createGoogleMerchantServiceAccountAuth();
  const merchantApi = google.merchantapi("accounts_v1");

  const res =
    await merchantApi.accounts.developerRegistration.getAccountForGcpRegistration(
      {
        auth,
      },
    );
  console.log("Existing registration:", res.data);
  return;
}
