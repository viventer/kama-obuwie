import { expect, test } from "@playwright/test";
import { MAIL_SINK, PRODUCT_ID, STORAGE_STATE } from "./support/constants";

test("a COD purchase ends on the thank-you page and the order shows up in the panel", async ({ page, browser }) => {
  const lastName = `Zakup${Date.now()}`;

  await page.goto(`/product/${PRODUCT_ID}`);
  await page.getByRole("button", { name: "Odrzuć wszystkie" }).click();
  await page.getByRole("radio", { name: "38" }).click();
  await page.getByRole("button", { name: "Dodaj do koszyka" }).click();
  await page.getByRole("button", { name: "Przejdź do koszyka" }).click();
  await page.getByRole("checkbox", { name: /Akceptuję regulamin/ }).check();
  await page.getByRole("button", { name: "Do kasy" }).click();

  await page.getByLabel("Imię").fill("Jan");
  await page.getByLabel("Nazwisko").fill(lastName);
  await page.getByLabel("Numer telefonu").fill("600100200");
  await page.getByLabel("E-mail").fill(MAIL_SINK);
  await page.getByRole("button", { name: "Przejdź dalej" }).click();

  await page.getByLabel(/Kod pocztowy/).fill("00-001");
  await page.getByLabel(/Miejscowość/).fill("Warszawa");
  await page.getByLabel(/Ulica/).fill("Testowa");
  await page.getByLabel(/Nr budynku/).fill("1");
  // B27: an empty flat number made POST /api/orders fail, so the purchase fills it.
  await page.getByLabel("Nr mieszkania").fill("2");
  await page.getByLabel("Płatność przy odbiorze").check();
  await page.getByRole("button", { name: "Zamawiam i płacę" }).click();

  await expect(page).toHaveURL(/\/order\/thank-you\/.+/);
  await expect(page.getByRole("heading", { name: "Dziękujemy za zamówienie" })).toBeVisible();

  const admin = await browser.newContext({ storageState: STORAGE_STATE });
  const panel = await admin.newPage();
  await panel.goto("/admin-panel/orders/new");
  await expect(panel.getByText(`Jan ${lastName}`)).toBeVisible();
  await admin.close();
});
