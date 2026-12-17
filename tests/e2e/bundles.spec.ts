import { spawnSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { BUNDLE_MODELS } from "./support/bundle-models";
import {
  ADMIN_UID,
  COMPOSE_PROJECT,
  ROOT,
  STORAGE_STATE,
} from "./support/constants";

const PAGE = "/admin-panel/offers/bundles";

/** Seeds the proposals from inside the app container, the only one that reaches Redis (see support/bundles.ts). */
function seedProposals(): void {
  const result = spawnSync(
    "docker",
    [
      "compose",
      "-p",
      COMPOSE_PROJECT,
      "--project-directory",
      ROOT,
      "exec",
      "-T",
      "app",
      "node",
      "--env-file=.env.local",
      "--conditions=react-server",
      "--import",
      "tsx",
      "tests/e2e/support/bundles.ts",
      ADMIN_UID,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0)
    throw new Error(`bundles helper failed: ${result.stderr || result.stdout}`);
}

test.describe("with an admin session", () => {
  test.use({ storageState: STORAGE_STATE });

  test("a corrected proposal fails to publish and its link opens it again", async ({
    page,
  }) => {
    seedProposals();
    await page.goto(PAGE);

    const row = page.locator("article", {
      has: page.getByRole("heading", { name: BUNDLE_MODELS.new }),
    });
    const toggle = row.getByRole("button", {
      name: `Szczegóły ${BUNDLE_MODELS.new}`,
    });
    // A click before hydration does nothing, so repeat it until the row opens.
    await expect(async () => {
      if ((await toggle.getAttribute("aria-expanded")) !== "true")
        await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true", {
        timeout: 1_000,
      });
    }).toPass();

    // The correction: another model in one slot, saved on the server.
    await row
      .getByRole("button", {
        name: new RegExp(`^Zmień ${BUNDLE_MODELS.sneakers}`),
      })
      .click();
    const picker = page.getByRole("dialog", { name: "Zmień model: Sneakersy" });
    await picker
      .getByRole("button", { name: `Wybierz: ${BUNDLE_MODELS.otherSneakers}` })
      .click();
    await expect(picker).toBeHidden();
    await expect(row.getByRole("definition").nth(1)).toHaveText(
      BUNDLE_MODELS.otherSneakers,
    );
    await page.reload();
    await expect(row.getByRole("definition").nth(1)).toHaveText(
      BUNDLE_MODELS.otherSneakers,
    );

    const confirm = page.getByRole("dialog", { name: "Opublikować 1 zestaw?" });
    await expect(async () => {
      await page.getByRole("button", { name: "Opublikuj 1 zestaw" }).click();
      await expect(confirm).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await confirm.getByRole("button", { name: "Opublikuj" }).click();

    // Allegro does not know the offers: refused before anything there changes. A retried run shows the newest first.
    const actions = page.getByRole("region", { name: "Akcje zestawów" });
    await expect(actions.getByText("Nieudane: 1").first()).toBeVisible({
      timeout: 90_000,
    });
    await expect(
      row.getByText("Ostatnia publikacja się nie udała."),
    ).toBeVisible();

    const fix = actions
      .getByRole("link", { name: `Popraw propozycję: ${BUNDLE_MODELS.new}` })
      .first();
    // Twice on the same open page: from another tab, then with the row closed again.
    await page.getByRole("tab", { name: /Starsze bez zestawu/ }).click();
    await expect(row).toBeHidden();
    for (const _ of [1, 2]) {
      await fix.click();
      await expect(
        page.getByRole("tab", { name: /Nowe/, selected: true }),
      ).toBeVisible();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(toggle).toBeFocused();
      await expect(toggle).toBeInViewport();
      await expect(page).toHaveURL(PAGE);
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
    }
  });
});
