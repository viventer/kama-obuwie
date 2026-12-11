import { afterAll, beforeAll, expect, it } from "vitest";
import { insertProductsToGoogleMerchantCenter } from "@/modules/offers/server/merchantCenter/manageProducts";
import {
  assertGmcTestAccount,
  deleteOwnGmcProduct,
  sandboxGmcProduct,
} from "../../drivers/integrations/gmc";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";

const offerId = `${sandboxDataPrefix()}gmc`;
let attempted = false;

beforeAll(assertGmcTestAccount);

afterAll(async () => {
  if (!attempted) return;
  const deleted = await deleteOwnGmcProduct(offerId);
  console.info(`GMC cleanup: ${offerId} deleted=${deleted}`);
});

it("the GMC test account accepts a product inserted by the app", async () => {
  attempted = true;
  const [response] = await insertProductsToGoogleMerchantCenter([
    sandboxGmcProduct(offerId),
  ]);
  expect(response.data.offerId).toBe(offerId);
});
