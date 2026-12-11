import { expect, test } from "@playwright/test";
import {
  BRAND,
  CATEGORY_ID,
  PRODUCT_ID,
  SECOND_PRODUCT_ID,
} from "./support/constants";

test("the category page lists both seeded products", async ({ page }) => {
  await page.goto(`/listing/${CATEGORY_ID}`);
  await expect(
    page.getByRole("heading", { name: /półbuty męskie/i }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(BRAND) })).toHaveCount(
    2,
  );
  await expect(page.locator(`a[href*="${PRODUCT_ID}"]`)).not.toHaveCount(0);
  await expect(page.locator(`a[href*="${SECOND_PRODUCT_ID}"]`)).not.toHaveCount(
    0,
  );
});
