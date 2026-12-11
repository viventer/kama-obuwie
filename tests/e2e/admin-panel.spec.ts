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

  // Going back from "sent" sends no e-mail and stays on the page, so the row can only disappear through refresh().
  test("an order moved back from sent leaves the list without a reload", async ({
    page,
  }) => {
    await page.goto("/admin-panel/orders/sent");
    const item = page.getByRole("menuitem", {
      name: "Cofnij do gotowe do wysyłki",
    });
    // A click before hydration does nothing, so repeat it until the menu opens.
    await expect(async () => {
      await page.getByRole("button", { name: "Otwórz menu" }).click();
      await expect(item).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await item.click();
    await expect(page.getByText("Brak zamówień.")).toBeVisible();

    await page.goto("/admin-panel/orders/ready-for-shipment");
    await expect(
      page.getByRole("button", { name: "Otwórz menu" }),
    ).toBeVisible();
  });
});
