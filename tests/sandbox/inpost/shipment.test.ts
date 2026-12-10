import { afterAll, expect, it } from "vitest";
import { inpostCancelShipment, inpostCreateLabeledShipment, inpostTrackedShipmentIds } from "../../drivers/integrations/inpost";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";

const prefix = sandboxDataPrefix();
const reference = `${prefix}paczka`;
let cleaned: boolean | undefined;
let shipmentId: number | undefined;

afterAll(async () => {
  if (cleaned === true) return;
  for (const id of inpostTrackedShipmentIds()) {
    const cancel = await inpostCancelShipment(id).catch(() => undefined);
    if (cancel?.cancelled) cleaned = true;
  }
});

it("sandbox ShipX tworzy jedną przesyłkę, oddaje etykietę PDF i próbuje ją anulować", async () => {
  const result = await inpostCreateLabeledShipment(reference);
  shipmentId = result.shipmentId;
  cleaned = result.cancelled;
  console.info(
    `INPOST_CLEANUP id=${result.shipmentId} cancelled=${result.cancelled} cancelStatus=${result.cancelStatus} shipmentStatus=${result.shipmentStatus}`,
  );
  expect(result.reference).toBe(reference);
  expect(result.labelStatus).toBe(200);
  expect(result.pdf).toBe(true);
}, 150_000);
