import { spawnSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { STORAGE_STATE } from "./support/constants";

/** The helper imports server-only code, so it runs the way global-setup runs the seed. */
function helper(command: "start" | "fix", argument: string): void {
  const result = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "tests/e2e/support/background-actions.ts",
      command,
      argument,
    ],
    { cwd: process.cwd(), stdio: "inherit", env: process.env },
  );
  if (result.status !== 0)
    throw new Error(`background-actions helper "${command}" failed.`);
}

test.describe("with an admin session", () => {
  test.use({ storageState: STORAGE_STATE });

  test("a failed item is retried and the result shows without a reload", async ({
    page,
  }) => {
    const id = `e2e-${Date.now()}`;
    helper("start", id);

    await page.goto(`/admin-panel/background-actions?akcja=${id}`);
    const block = page.locator(`#akcja-${id}`);
    const row = block.locator("ul li", { hasText: "Element z błędem" });
    // The reason is visible without expanding; the other two items did not stop.
    await expect(
      row.getByText("Brak wymaganego pola w danych testowych."),
    ).toBeVisible();
    await expect(block.getByText("udane 2 z 3")).toBeVisible();

    // Marks this document: a reload would remove it.
    await page.evaluate(() => Object.assign(window, { notReloaded: true }));

    helper("fix", "data-1");
    await row.getByRole("button", { name: "Ponów: Element z błędem" }).click();

    await expect(row.getByText("Udane", { exact: true })).toBeVisible();
    await expect(block.getByText("udane 3 z 3")).toBeVisible();
    expect(await page.evaluate(() => "notReloaded" in window)).toBe(true);
  });
});
