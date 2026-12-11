import { expect, it } from "vitest";
import { registerTransaction } from "@/modules/checkout/server/p24";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";

it("registers a transaction in the Przelewy24 sandbox", async () => {
  const { token, sessionId } = await registerTransaction(
    { amount: 100, email: "buyer.sandbox@example.com" },
    "sandbox-order",
    `${sandboxDataPrefix()}order`,
  );
  expect(token).toMatch(/\S/);
  expect(sessionId).toMatch(/\S/);
});
