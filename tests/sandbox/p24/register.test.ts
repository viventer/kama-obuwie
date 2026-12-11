import { expect, it } from "vitest";
import { registerTransaction } from "@/integrations/p24/client";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";

it("registers a transaction in the Przelewy24 sandbox", async () => {
  const { url, sessionId } = await registerTransaction({
    amount: 100,
    email: "buyer.sandbox@example.com",
    orderId: "sandbox-order",
    orderNumber: `${sandboxDataPrefix()}order`,
  });
  expect(url).toMatch(/\/trnRequest\/\S/);
  expect(sessionId).toMatch(/\S/);
});
