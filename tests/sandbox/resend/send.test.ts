import { expect, it } from "vitest";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";
import { sendSandboxOrderCreatedEmail } from "../../drivers/integrations/resend";

it("sends one order email to the Resend test address", async () => {
  const id = await sendSandboxOrderCreatedEmail(`${sandboxDataPrefix()}order`);
  expect(id).toMatch(/\S/);
});
