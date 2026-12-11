import "server-only";

import { google } from "googleapis";
import { getGmcEnv } from "@/server/env";

export function createGmcAuth() {
  const { GOOGLE_MERCHANT_CLIENT_EMAIL, GOOGLE_MERCHANT_PRIVATE_KEY } =
    getGmcEnv();

  return new google.auth.JWT({
    email: GOOGLE_MERCHANT_CLIENT_EMAIL,
    key: GOOGLE_MERCHANT_PRIVATE_KEY.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/content"],
  });
}
