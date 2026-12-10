import { expect, it } from "vitest";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";
import { sendSandboxOrderCreatedEmail } from "../../drivers/integrations/resend";

it("szew S2 wysyła jeden mail o zamówieniu na adres testowy Resend", async () => {
  const id = await sendSandboxOrderCreatedEmail(`${sandboxDataPrefix()}zamowienie`);
  expect(id).toMatch(/\S/);
});
