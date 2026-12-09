import { expect, it } from "vitest";
import { sandboxGap } from "../../support/known-bug";

const gmcReady = ["GOOGLE_MERCHANT_ID", "GOOGLE_MERCHANT_CLIENT_EMAIL", "GOOGLE_MERCHANT_PRIVATE_KEY", "GOOGLE_MERCHANT_DATASOURCE"].every(
  (name) => Boolean(process.env[name]),
);

if (!gmcReady) {
  sandboxGap("GAP-GMC", "brak kluczy konta testowego GMC");
} else {
  it("klucze konta testowego GMC są ustawione", () => {
    expect(process.env.GOOGLE_MERCHANT_ID).toBeTruthy();
  });
}
