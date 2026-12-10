import { expect, test } from "@playwright/test";
import { STORAGE_STATE } from "./support/constants";

test.use({ storageState: STORAGE_STATE });

test("panel zamówień otwiera się i nie przekierowuje na allegro-connect", async ({ page }) => {
  const status = page.waitForResponse((response) => response.url().includes("/api/allegro/status"));
  await page.goto("/admin-panel/orders/processing");
  const body = (await (await status).json()) as { AL1?: unknown };
  expect(body.AL1).toBe(true);
  await expect(page.getByText("Brak zamówień.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin-panel\/orders\/processing$/);
});
