import { expect, it } from "vitest";
import { allegroCurrentLogin, leasedAl1FieldNames } from "../../drivers/integrations/allegro";

it("w emulatorze zostaje sam access token AL1, bez refresh tokenu", async () => {
  expect(await leasedAl1FieldNames()).toEqual(["accessToken", "expiresAt"]);
});

it("dzierżawiony token AL1 otwiera GET /me na koncie sklepu", async () => {
  expect(await allegroCurrentLogin()).toBe(process.env.AL1_LOGIN);
});
