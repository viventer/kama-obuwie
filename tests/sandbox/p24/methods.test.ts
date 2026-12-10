import { expect, it } from "vitest";
import { p24PaymentMethodCount } from "../../drivers/integrations/p24";

it("sandbox Przelewy24 zwraca metody płatności bez rejestracji transakcji", async () => {
  expect(await p24PaymentMethodCount()).toBeGreaterThan(0);
});
