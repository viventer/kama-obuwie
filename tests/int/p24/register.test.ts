import { describe, expect } from "vitest";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { postP24Register } from "../../drivers/p24";
import { readOrder } from "../../drivers/orders";
import { knownBug } from "../../support/known-bug";
import { expectClientRefusal, isolateTests } from "../orders/_fixtures";

isolateTests();

describe("rejestracja płatności P24", () => {
  knownBug("B21", "rejestracja odrzuca zamówienie za pobraniem", async () => {
    const id = await seedOrder(buildOrder("COD"));
    if (!(await readOrder(id))) throw new Error("precondition: brak zamówienia COD");
    const res = await postP24Register({ orderId: id });
    await expectClientRefusal(res);
    const stored = await readOrder(id);
    expect(stored?.P24Transactions ?? []).toEqual([]);
  });

  knownBug("B21", "rejestracja odrzuca zamówienie P24, które nie czeka na płatność", async () => {
    const id = await seedOrder(buildOrder("P24", { fulfillment: { status: "CANCELLED" } }));
    const before = await readOrder(id);
    if (!before) throw new Error("precondition: brak zamówienia P24");
    const sessionsBefore = before.P24SessionIds?.length ?? 0;

    const res = await postP24Register({ orderId: id });
    await expectClientRefusal(res);

    const after = await readOrder(id);
    expect(after?.P24SessionIds?.length ?? 0).toBe(sessionsBefore);
    expect(after?.fulfillment?.status).toBe("CANCELLED");
  });
});
