import { spawnSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import {
  ADMIN_UID,
  COMPOSE_PROJECT,
  ROOT,
  STORAGE_STATE,
} from "./support/constants";

/**
 * The engine needs the stack's Redis and local QStash, so the helper runs in the app container, the way the demo
 * script does. Global setup has already checked that the container is this worktree's and the database is `e2e-*`
 * (Playwright cannot import own-db-guard.ts); the helper refuses any other database again from inside the container.
 */
function helper(...args: string[]): void {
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
      "tests/e2e/support/background-actions.ts",
      ...args,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0)
    throw new Error(
      `background-actions helper "${args[0]}" failed: ${result.stderr || result.stdout}`,
    );
}

test.describe("with an admin session", () => {
  test.use({ storageState: STORAGE_STATE });

  test("a failed item is retried and the result shows without a reload", async ({
    page,
  }) => {
    const id = `e2e-${Date.now()}`;
    // A suffix per run: a retried test must not find the data fixed by the first attempt.
    const suffix = id.slice(-6);
    helper("start", id, suffix, ADMIN_UID);

    await page.goto(`/admin-panel/background-actions?action=${id}`);
    const block = page.locator(`#akcja-${id}`);
    const row = block.locator("ul li", { hasText: "Element z błędem" });
    // The reason is visible without expanding; the other two items did not stop.
    await expect(
      row.getByText("Brak wymaganego pola w danych testowych."),
    ).toBeVisible();
    await expect(block.getByText("udane 2 z 3")).toBeVisible();

    // Marks this document: a reload would remove it.
    await page.evaluate(() => Object.assign(window, { notReloaded: true }));

    helper("fix", `data-3-${suffix}`);
    await row.getByRole("button", { name: "Ponów: Element z błędem" }).click();

    await expect(row.getByText("Udane", { exact: true })).toBeVisible();
    await expect(block.getByText("udane 3 z 3")).toBeVisible();
    expect(await page.evaluate(() => "notReloaded" in window)).toBe(true);
  });
});
