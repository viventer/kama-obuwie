import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { notificationSign, postP24Status, postP24StatusWatchingVerify, type P24Notification } from "../../drivers/p24";
import { readOrder } from "../../drivers/orders";
import { isolateTests } from "../orders/_fixtures";

isolateTests();

/**
 * Local stand-in for P24 (verify) and Resend (emails), the one approved exception to the no-mocks rule.
 * Resend reads RESEND_BASE_URL when its module loads, so this has to run before the app is imported.
 */
const fake = await vi.hoisted(async () => {
  const { createServer } = await import("node:http");
  const calls = { verify: 0, emails: 0 };
  const server = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.method === "PUT" && req.url === "/transaction/verify") {
        calls.verify += 1;
        res.end(JSON.stringify({ data: { status: "success" } }));
      } else if (req.method === "POST" && req.url === "/emails") {
        calls.emails += 1;
        res.end(JSON.stringify({ id: "email-1" }));
      } else {
        res.statusCode = 404;
        res.end("{}");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("fake P24: no port");
  const url = `http://127.0.0.1:${address.port}`;
  process.env.RESEND_BASE_URL = url;
  return { url, calls, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
});

afterAll(() => fake.close());
beforeEach(() => {
  fake.calls.verify = 0;
  fake.calls.emails = 0;
});

const P24_ORDER_ID = 424242;

async function seedInitiatedP24(): Promise<{ id: string; sessionId: string; amount: number }> {
  const order = buildOrder("P24");
  const sessionId = order.P24Transactions?.[0]?.sessionId;
  const amount = order.P24Transactions?.[0]?.amount;
  if (!sessionId || amount == null) throw new Error("precondition: P24 fixture without an INITIATED transaction");
  const id = await seedOrder(order);
  return { id, sessionId, amount };
}

function notification(sessionId: string, amount: number, sign?: string): P24Notification {
  const fields = {
    merchantId: 1,
    posId: 1,
    sessionId,
    amount,
    originAmount: amount,
    currency: "PLN",
    orderId: P24_ORDER_ID,
    methodId: 1,
    statement: "test",
  };
  return { ...fields, sign: sign ?? notificationSign(fields) };
}

describe("P24 status notification", () => {
  it("rejects a bad signature with 400, keeps the transaction INITIATED and does not call P24", async () => {
    const { id, sessionId, amount } = await seedInitiatedP24();
    const { result, verifyCalls } = await postP24StatusWatchingVerify(
      notification(sessionId, amount, "bad-signature"),
    );
    const stored = await readOrder(id);
    const tx = stored?.P24Transactions?.find((item) => item.sessionId === sessionId);
    if (!tx) throw new Error("precondition: no transaction after the notification");

    expect(result.status).toBe(400);
    expect(tx.status).toBe("INITIATED");
    expect(verifyCalls).toBe(0);
  });

  it("answers 503 and keeps the transaction INITIATED when P24 is unavailable", async () => {
    const { id, sessionId, amount } = await seedInitiatedP24();
    const { result, verifyCalls } = await postP24StatusWatchingVerify(notification(sessionId, amount));
    const stored = await readOrder(id);
    const tx = stored?.P24Transactions?.find((item) => item.sessionId === sessionId);
    if (!tx) throw new Error("precondition: no transaction after the notification");

    expect(verifyCalls).toBe(1);
    expect(result.status).toBe(503);
    expect(tx.status).toBe("INITIATED");
  });

  it("completes the payment once: parallel and repeated notifications change nothing more and send one e-mail", async () => {
    const { id, sessionId, amount } = await seedInitiatedP24();
    const body = notification(sessionId, amount);
    const previousUrl = process.env.NEXT_PUBLIC_P24_API_BASE_URL;
    process.env.NEXT_PUBLIC_P24_API_BASE_URL = fake.url;
    try {
      const parallel = await Promise.all([postP24Status(body), postP24Status(body)]);
      const afterParallel = await readOrder(id);
      const repeated = await postP24Status(body);
      const afterRepeat = await readOrder(id);

      expect(parallel.map((result) => result.status)).toEqual([200, 200]);
      expect(repeated.status).toBe(200);
      expect(afterParallel?.fulfillment?.status).toBe("NEW");
      expect(afterParallel?.P24Transactions).toEqual([
        expect.objectContaining({ sessionId, status: "COMPLETED", isRedundant: false }),
      ]);
      expect(afterRepeat).toEqual(afterParallel);
      expect(fake.calls.emails).toBe(1);
    } finally {
      process.env.NEXT_PUBLIC_P24_API_BASE_URL = previousUrl;
    }
  });
});
