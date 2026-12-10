import { expect, test } from "@playwright/test";
import { PRODUCT_BRAND, PRODUCT_ID } from "./support/constants";

test("strona produktu z seedu pokazuje markę", async ({ page }) => {
  const response = await page.goto(`/product/${PRODUCT_ID}`);
  expect(response?.status() ?? 500).toBeLessThan(500);
  await expect(page.getByText("Nie znaleziono strony")).toHaveCount(0);
  await expect(page.getByText(PRODUCT_BRAND).first()).toBeVisible();
});
