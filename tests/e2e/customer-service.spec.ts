import { expect, test } from "@playwright/test";
import { STORAGE_STATE } from "./support/constants";

const PREVIEW = "/admin-panel/dev/customer-service";

/**
 * Allegro has no test buyer, so the flow runs on the preview of the states (`fixtures.ts`): the actions there are stand-ins
 * that change nothing and nothing leaves the app. What is under test is the screen itself: a ready proposal, one click on
 * "Wyślij", and the way to the next case of the queue.
 */
test.describe("with an admin session", () => {
  test.use({ storageState: STORAGE_STATE });

  test("a message with a proposal is sent and the next case opens", async ({
    page,
  }) => {
    await page.goto(`${PREVIEW}?scene=readyProposal`);
    const thread = page.getByRole("article", { name: "Sprawa ola_biega" });
    await expect(thread).toBeVisible();
    await expect(
      thread.getByRole("textbox", { name: "Odpowiedź do ola_biega" }),
    ).toHaveValue(/Rozmiar 38 tych sneakersów jest obecnie dostępny/);

    // A click before hydration does nothing, so repeat it until the sending starts.
    const send = thread.getByRole("button", { name: "Wyślij", exact: true });
    const done = thread.getByRole("status").filter({ hasText: "Wysłano o" });
    await expect(async () => {
      // A click that did start the sending leaves no "Wyślij" to click again.
      if (!(await done.isVisible())) await send.click({ timeout: 2_000 });
      await expect(done).toBeVisible({ timeout: 1_500 });
    }).toPass();
    await expect(done).toContainText("Wątek rozwiązany.");

    // "Następna" is the first other case of "W toku", and it opens in place of this one.
    const next = thread.getByRole("link", { name: /^Następna: user_7731/ });
    await expect(next).toBeVisible();
    await next.click();
    await expect(
      page.getByRole("article", { name: "Sprawa user_7731" }),
    ).toBeVisible();
    await expect(
      page.getByRole("article", { name: "Sprawa ola_biega" }),
    ).toHaveCount(0);
  });
});
