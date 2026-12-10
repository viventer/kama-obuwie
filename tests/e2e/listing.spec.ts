import { expect, test } from "@playwright/test";

test("listing katalogu zawiera oba produkty z seedu", async ({ page }) => {
  const response = await page.goto("/listing");
  expect(response?.status() ?? 500).toBeLessThan(500);
  await expect(page.getByRole("link", { name: /E2eBut/ })).toHaveCount(2);
  await expect(page.locator('a[href*="e2e-product-MC-E2E-1"]')).not.toHaveCount(0);
  await expect(page.locator('a[href*="e2e-product-MC-E2E-2"]')).not.toHaveCount(0);
});

test("kategoria z seedu listuje oba produkty", async ({ page }) => {
  const response = await page.goto("/listing/category-1");
  expect(response?.status() ?? 500).toBeLessThan(500);
  await expect(page.getByRole("heading", { name: /półbuty męskie/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /E2eBut/ })).toHaveCount(2);
  await expect(page.locator('a[href*="e2e-product-MC-E2E-1"]')).not.toHaveCount(0);
  await expect(page.locator('a[href*="e2e-product-MC-E2E-2"]')).not.toHaveCount(0);
});
