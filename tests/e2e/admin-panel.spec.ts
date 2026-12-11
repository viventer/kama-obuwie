import { expect, test } from "@playwright/test";
import { STORAGE_STATE } from "./support/constants";

test.describe("without a session", () => {
  test("the panel redirects to the login screen", async ({ page }) => {
    await page.goto("/admin-panel/orders/processing");
    await expect(page).toHaveURL(/\/admin-auth\/login$/);
    await expect(
      page.getByText(
        "Logowanie jest wymagane aby uzyskać dostęp do admin panelu.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Kontynuuj przez Google" }),
    ).toBeVisible();
  });
});

test.describe("with an admin session", () => {
  test.use({ storageState: STORAGE_STATE });

  test("the panel does not redirect to allegro-connect", async ({ page }) => {
    const status = page.waitForResponse((response) =>
      response.url().includes("/api/allegro/status"),
    );
    await page.goto("/admin-panel/orders/processing");
    expect(await (await status).json()).toMatchObject({ AL1: true });
    await expect(page.getByText("Brak zamówień.")).toBeVisible();
    await expect(page).toHaveURL(/\/admin-panel\/orders\/processing$/);
  });
});
