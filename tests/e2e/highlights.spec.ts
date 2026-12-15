import { expect, test } from "@playwright/test";
import { STORAGE_STATE } from "./support/constants";
import { PROMO_MODELS } from "./support/promotions";

const PAGE = "/admin-panel/offers/highlights";

/**
 * The offers come from `seedPromotionSnapshot`: Allegro does not know them, so nothing is ever bought. Whether the
 * action ends refused, retried or still running, the page must show it with exactly the offers that were sent.
 */
test.describe("with an admin session", () => {
  test.use({ storageState: STORAGE_STATE });

  test("an offer removed in the confirmation is not sent, and the action shows after leaving the page", async ({
    page,
  }) => {
    await page.goto(PAGE);
    const dialog = page.getByRole("dialog", { name: /Włączyć wyróżnienia/ });
    // A click before hydration does nothing, so repeat it until the window opens.
    await expect(async () => {
      await page.getByRole("button", { name: /Włącz wyróżnienia/ }).click();
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();

    // The three proposals: 3 × 5,90 zł. Removing one leaves two, and the cost and the button follow.
    await expect(
      dialog.getByRole("heading", { name: /Włączyć wyróżnienia\?/ }),
    ).toHaveText("Włączyć wyróżnienia? 3 oferty, 17,70 zł");
    await dialog
      .getByRole("button", { name: `Usuń z wyboru: ${PROMO_MODELS[1]}` })
      .click();
    await expect(
      dialog.getByRole("heading", { name: /Włączyć wyróżnienia\?/ }),
    ).toHaveText("Włączyć wyróżnienia? 2 oferty, 11,80 zł");
    await dialog.getByRole("button", { name: "Włącz za 11,80 zł" }).click();
    await expect(dialog).toBeHidden();

    // The action of two offers stands above the list (progress, or the result when Allegro refuses at once).
    const actions = page.getByRole("region", { name: "Akcje wyróżnień" });
    const block = actions.locator("li[id^='akcja-']");
    await expect(block).toHaveCount(1);
    await expect(block).toContainText(/ z 2\b/);
    await expect(block).not.toContainText(/ z 3\b/);

    // Another page and back: the same action, with its progress or result.
    await page.goto("/admin-panel/orders/processing");
    await expect(page.getByText("Brak zamówień.")).toBeVisible();
    await page.goto(PAGE);
    await expect(block).toHaveCount(1);
    await expect(block).toContainText(/ z 2\b/);
    await expect(block).not.toContainText(/ z 3\b/);
  });
});
