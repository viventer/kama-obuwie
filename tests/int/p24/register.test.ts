import { describe, expect, it } from "vitest";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { postP24Register } from "../../drivers/p24";
import { readOrder } from "../../drivers/orders";
import { expectClientRefusal, isolateTests } from "../orders/_fixtures";

isolateTests();

describe("P24 payment registration", () => {
  it("rejects a cash-on-delivery order", async () => {
    const id = await seedOrder(buildOrder("COD"));
    if (!(await readOrder(id))) throw new Error("precondition: COD order missing");
    const res = await postP24Register({ orderId: id });
    await expectClientRefusal(res);
    const stored = await readOrder(id);
    expect(stored?.P24Transactions ?? []).toEqual([]);
  });

  it("rejects a P24 order that is not awaiting payment", async () => {
    const id = await seedOrder(buildOrder("P24", { fulfillment: { status: "CANCELLED" } }));
    const before = await readOrder(id);
    if (!before) throw new Error("precondition: P24 order missing");
    const sessionsBefore = before.P24SessionIds?.length ?? 0;

    const res = await postP24Register({ orderId: id });
    await expectClientRefusal(res);

    const after = await readOrder(id);
    expect(after?.P24SessionIds?.length ?? 0).toBe(sessionsBefore);
    expect(after?.fulfillment?.status).toBe("CANCELLED");
  });
});
