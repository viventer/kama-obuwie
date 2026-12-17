import { beforeEach, expect, it, vi } from "vitest";
import {
  createInpostShipmentAction,
  getLabelUrlAction,
} from "@/modules/shipping/actions";
import { fake } from "../../drivers/fakeServices";
import { readOrder } from "../../drivers/orders";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { buildShipmentForm } from "../../fixtures/shipment";
import { isolateTests } from "../../support/intTests";
import { asRole } from "../../support/session";

isolateTests();

beforeEach(() => {
  vi.restoreAllMocks();
});

const LABEL_PATH = /^labels\/[0-9a-f-]{36}\.pdf$/;

const create = (orderId: string) =>
  asRole("ADMIN", () => createInpostShipmentAction(buildShipmentForm(orderId)));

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
    LABEL_PATH,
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
  expect(saved?.labelFilePath).toMatch(LABEL_PATH);
});

const sentShipment = () =>
  fake.requests.find(
    ({ method, url }) => method === "POST" && url.endsWith("/shipments"),
  )?.body;

it("a cash-on-delivery courier parcel collects the whole order and is insured for the same amount", async () => {
  const orderId = await seedOrder(
    buildOrder("COD", {
      summary: { totalToPay: { amount: "208.99", currency: "PLN" } },
    }),
  );

  expect(await create(orderId)).toMatchObject({ ok: true });

  const total = { amount: 208.99, currency: "PLN" };
  expect(sentShipment()).toMatchObject({
    service: "inpost_courier_standard",
    receiver: {
      phone: "600100200",
      address: { building_number: "1 / 2", post_code: "00-001" },
    },
    parcels: [
      {
        dimensions: { length: 640, width: 380, height: 190, unit: "mm" },
        weight: { amount: 1.5, unit: "kg" },
      },
    ],
    cod: total,
    insurance: total,
  });
});

it("a paid parcel for a locker collects nothing and is insured for the goods that were not refunded", async () => {
  const { delivery } = buildOrder();
  const orderId = await seedOrder(
    buildOrder("P24", {
      summary: { totalToPay: { amount: "309.99", currency: "PLN" } },
      delivery: delivery && {
        ...delivery,
        method: "parcelLocker",
        cost: { amount: "9.99", currency: "PLN" },
        pickupPoint: {
          id: "WAW01A",
          name: "WAW01A",
          description: null,
          address: {
            street: "Testowa 1",
            city: "Warszawa",
            zipCode: "00-001",
            countryCode: "PL",
          },
        },
      },
      refund: {
        type: "PARTIAL",
        amount: { amount: "100.00", currency: "PLN" },
      },
    }),
  );

  expect(await create(orderId)).toMatchObject({ ok: true });

  const sent = sentShipment();
  expect(sent).toMatchObject({
    service: "inpost_locker_standard",
    parcels: [{ template: "small" }],
    custom_attributes: { target_point: "WAW01A" },
    insurance: { amount: 200, currency: "PLN" },
  });
  expect(sent).not.toHaveProperty("cod");
  expect(sent?.receiver).not.toHaveProperty("address");
});
