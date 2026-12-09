import { describe, expect } from "vitest";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { notificationSign, postP24Status, postP24StatusWatchingVerify, type P24Notification } from "../../drivers/p24";
import { readOrder } from "../../drivers/orders";
import { knownBug } from "../../support/known-bug";
import { isolateTests } from "../orders/_fixtures";

isolateTests();

const P24_ORDER_ID = 424242;

async function seedInitiatedP24(): Promise<{ id: string; sessionId: string; amount: number }> {
  const order = buildOrder("P24");
  const sessionId = order.P24Transactions?.[0]?.sessionId;
  const amount = order.P24Transactions?.[0]?.amount;
  if (!sessionId || amount == null) throw new Error("precondition: fixture P24 bez transakcji INITIATED");
  const id = await seedOrder(order);
  return { id, sessionId, amount };
}

function notification(sessionId: string, amount: number, sign: string): P24Notification {
  return {
    merchantId: 0,
    posId: 0,
    sessionId,
    amount,
    originAmount: amount,
    currency: "PLN",
    orderId: P24_ORDER_ID,
    methodId: 1,
    statement: "test",
    sign,
  };
}

describe("powiadomienie P24", () => {
  knownBug(
    "B4",
    "powiadomienie ze złym podpisem jest odrzucane, transakcja zostaje INITIATED, a weryfikacja w P24 nie jest wołana",
    async () => {
      const { id, sessionId, amount } = await seedInitiatedP24();
      const { result, verifyCalls } = await postP24StatusWatchingVerify(
        notification(sessionId, amount, "zly-podpis"),
      );
      const stored = await readOrder(id);
      const tx = stored?.P24Transactions?.find((item) => item.sessionId === sessionId);
      if (!tx) throw new Error("precondition: brak transakcji po powiadomieniu");

      expect(result.status).toBeGreaterThanOrEqual(400);
      expect(result.status).toBeLessThan(500);
      expect(tx.status).toBe("INITIATED");
      expect(verifyCalls).toBe(0);
    },
  );

  // Drugie, już poprawne powiadomienie, które potwierdza płatność, jest w sandboksie (1.5):
  // w int P24 to 127.0.0.1:9, więc weryfikacja nie może się udać.
  knownBug(
    "B20",
    "niedostępność weryfikacji P24 nie oznacza transakcji jako FAILED i nie odpowiada 2xx",
    async () => {
      const { id, sessionId, amount } = await seedInitiatedP24();
      const sign = notificationSign(notification(sessionId, amount, ""));
      const result = await postP24Status(notification(sessionId, amount, sign));
      const stored = await readOrder(id);
      const tx = stored?.P24Transactions?.find((item) => item.sessionId === sessionId);
      if (!tx) throw new Error("precondition: brak transakcji po powiadomieniu");

      expect(result.status).toBeGreaterThanOrEqual(400);
      expect(tx.status).toBe("INITIATED");
    },
  );
});
