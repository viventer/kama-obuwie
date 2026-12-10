import { expect, test } from "@playwright/test";
import { PRODUCT_BRAND } from "./support/constants";

test("strona główna renderuje produkt z seedu", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(PRODUCT_BRAND, { exact: true }).first()).toBeVisible();
});
