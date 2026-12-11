import { afterAll, beforeEach, expect, it, vi } from "vitest";
import type { CreateInpostShipmentData } from "@/integrations/inpost/schemas";
import {
  createInpostShipmentAction,
  getLabelUrlAction,
} from "@/modules/shipping/actions";
import { readOrder } from "../../drivers/orders";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { asRole } from "../../support/session";
import { isolateTests } from "../orders/_fixtures";

isolateTests();

// The InPost client reads its base URL when it is first used, so the stand-in has to run before the app is imported.
const fake = await vi.hoisted(async () => {
  const { startP24Fake } = await import("../../drivers/p24Fake");
  return startP24Fake();
});

afterAll(() => fake.close());
beforeEach(() => {
  fake.reset();
  vi.restoreAllMocks();
});

const lockerShipment: CreateInpostShipmentData = {
  receiver: {
    email: "jan@test.local",
    phone: "600100200",
    first_name: "Jan",
    last_name: "Kowalski",
  },
  parcels: [{ template: "small" }],
  custom_attributes: {
    target_point: "WAW01A",
    sending_method: "dispatch_order",
  },
  service: "inpost_locker_standard",
  reference: "ZAM-TEST",
};

const create = (orderId: string) =>
  asRole("ADMIN", () =>
    createInpostShipmentAction({ orderId, data: lockerShipment }),
  );

it("a failed label after a paid shipment still saves the shipment on the order and the label can be fetched later", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  fake.mode.inpostLabel = "down";
  const orderId = await seedOrder(buildOrder("COD"));

  const result = await create(orderId);

  expect(result).toMatchObject({
    ok: true,
    data: {
      parcelNumber: "TRACK1001",
      labelUrl: null,
      isSaved: true,
      warnings: [expect.stringContaining("nie udało się pobrać etykiety")],
    },
  });
  expect(fake.inpostShipments).toBe(1);
  const saved = (await readOrder(orderId))?.shipment;
  expect(saved).toMatchObject({
    isCreated: true,
    parcelNumbers: ["TRACK1001"],
    shipmentIds: { TRACK1001: "1001" },
    carrier: "Inpost",
  });
  expect(saved?.labelFilePath).toBeUndefined();
  const logged = JSON.stringify(error.mock.calls);
  expect(logged).toContain(orderId);
  expect(logged).not.toMatch(/fixture-inpost-token|jan@test\.local/);

  fake.mode.inpostLabel = "ok";
  const link = await asRole("ADMIN", () => getLabelUrlAction({ orderId }));
  expect(link).toMatchObject({ ok: true });
  expect((await readOrder(orderId))?.shipment?.labelFilePath).toMatch(
    /^labels\/1001_\d+\.pdf$/,
  );
  expect(fake.inpostShipments).toBe(1);
});

it("a second shipment on an order adds its parcel and keeps the first, also when InPost confirms the first one late", async () => {
  fake.inpostPendingReads = 1;
  const orderId = await seedOrder(buildOrder("COD"));

  const first = await create(orderId);
  const second = await create(orderId);

  expect(first).toMatchObject({ ok: true, data: { warnings: [] } });
  expect(second).toMatchObject({ ok: true, data: { warnings: [] } });
  const saved = (await readOrder(orderId))?.shipment;
  expect(saved?.parcelNumbers).toEqual(["TRACK1001", "TRACK1002"]);
  expect(saved?.shipmentIds).toEqual({ TRACK1001: "1001", TRACK1002: "1002" });
  expect(saved?.labelFilePath).toMatch(/^labels\/1002_\d+\.pdf$/);
});
