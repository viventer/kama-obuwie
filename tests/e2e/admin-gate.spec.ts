import { expect, test } from "@playwright/test";

test("wejście do panelu bez sesji kończy się ekranem logowania", async ({ page, request }) => {
  const denied = await request.get("/admin-panel/orders/processing", { maxRedirects: 0 });
  expect(denied.status()).toBeGreaterThanOrEqual(300);
  expect(denied.status()).toBeLessThan(400);
  expect(denied.headers().location ?? "").toContain("/admin-auth/login");

  const response = await page.goto("/admin-panel/orders/processing");
  expect(response?.status() ?? 500).toBeLessThan(500);
  await expect(page).toHaveURL(/\/admin-auth\/login$/);
  await expect(page.getByText("Zaloguj się")).toBeVisible();
  await expect(
    page.getByText("Logowanie jest wymagane aby uzyskać dostęp do admin panelu."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Kontynuuj przez Google" })).toBeVisible();
});

test("endpoint panelu bez sesji zwraca 401", async ({ request }) => {
  const response = await request.get("/api/allegro/status");
  expect(response.status()).toBe(401);
});
