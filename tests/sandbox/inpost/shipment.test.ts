import { expect, it } from "vitest";
import { createInpostShipmentAction } from "@/modules/shipping/actions";
import { useEmulatorState } from "../../drivers/integrations/emulator";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";
import { firstSandboxLocker } from "../../drivers/integrations/inpost";
import { readOrder } from "../../drivers/orders";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { buildShipmentForm } from "../../fixtures/shipment";
import { asRole } from "../../support/session";

useEmulatorState();

// A paid InPost shipment cannot be cancelled: every run leaves one in the sandbox.
it("creates a shipment, stores its PDF label and saves it on the order", async () => {
  const locker = await firstSandboxLocker();
  const { buyer, delivery } = buildOrder();
  const orderId = await seedOrder(
    buildOrder("COD", {
      // InPost refuses the address `.local` of the fixture.
      buyer: { ...buyer, email: "odbiorca.sandbox@example.com" },
      delivery: delivery && {
        ...delivery,
        method: "parcelLocker",
        pickupPoint: {
          id: locker,
          name: locker,
          description: null,
          address: {
            street: "Testowa 1",
            city: "Warszawa",
            zipCode: "00-001",
            countryCode: "PL",
          },
        },
      },
    }),
  );

  const result = await asRole("ADMIN", () =>
    createInpostShipmentAction({
      ...buildShipmentForm(orderId),
      reference: `${sandboxDataPrefix()}parcel`,
    }),
  );

  if (!result.ok)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  expect(result.data.warnings).toEqual([]);
  const shipment = (await readOrder(orderId))?.shipment;
  expect(shipment).toMatchObject({
    isCreated: true,
    parcelNumbers: [result.data.parcelNumber],
    shipmentIds: { [result.data.parcelNumber]: result.data.shipmentId },
  });
  expect(shipment?.labelFilePath).toBe(result.data.labelPath);
  const pdf = Buffer.from(
    await (await fetch(result.data.labelUrl ?? "")).arrayBuffer(),
  );
  expect(pdf.subarray(0, 4).toString("ascii")).toBe("%PDF");
}, 90_000);
