import { expect, test } from "@playwright/test";
import { STORAGE_STATE } from "./support/constants";
import { PROMO_MODELS } from "./support/promotions";

const PAGE = "/admin-panel/offers/highlights";

/**
 * The offers come from `seedPromotionSnapshot`: Allegro does not know them, so the server refuses and nothing is ever
 * bought. Leaving the page during an action is covered by background-actions.spec.ts.
 */
test.describe("with an admin session", () => {
  test.use({ storageState: STORAGE_STATE });

  test("an offer removed in the confirmation is neither counted in the cost nor sent", async ({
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

    // The server asks Allegro again before it starts anything, and its refusal names exactly the offers it received.
    const refusal = page.getByText(/Nieaktywne na Allegro: /);
    await expect(refusal).toContainText(PROMO_MODELS[0]);
    await expect(refusal).toContainText(PROMO_MODELS[2]);
    await expect(refusal).not.toContainText(PROMO_MODELS[1]);
    // Nothing started: the window keeps the choice for another try.
    await expect(dialog).toBeVisible();
  });
});
