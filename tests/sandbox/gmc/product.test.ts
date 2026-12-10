import { afterAll, expect, it } from "vitest";
import { gmcDeleteOwnProduct, gmcReadOwnOfferId, gmcUpsertOwnProduct } from "../../drivers/integrations/gmc";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";

const prefix = sandboxDataPrefix();
const offerId = `${prefix}gmc`;
let created = false;
let deleteResult: { deleted: boolean; status: number } | undefined;

afterAll(async () => {
  if (!created || deleteResult?.deleted) return;
  deleteResult = await gmcDeleteOwnProduct(offerId).catch(() => ({ deleted: false, status: 0 }));
  console.info(`GMC_CLEANUP offerId=${offerId} deleted=${deleteResult.deleted} status=${deleteResult.status}`);
});

it("konto testowe GMC przyjmuje produkt z prefiksem przebiegu, odczyt go zwraca i usuwa ten wpis", async () => {
  await gmcUpsertOwnProduct(offerId);
  created = true;
  expect(await gmcReadOwnOfferId(offerId)).toBe(offerId);
  deleteResult = await gmcDeleteOwnProduct(offerId);
  console.info(`GMC_CLEANUP offerId=${offerId} deleted=${deleteResult.deleted} status=${deleteResult.status}`);
  expect(deleteResult.deleted, `produkt ${offerId} został, HTTP ${deleteResult.status}`).toBe(true);
}, 150_000);
