import { expect, it } from "vitest";
import { p24TestAccess } from "../../drivers/integrations/p24";

it("sandbox Przelewy24 potwierdza dane dostępowe sklepu", async () => {
  expect(await p24TestAccess()).toBe(true);
});
