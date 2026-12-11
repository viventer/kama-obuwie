import { expect, it } from "vitest";
import {
  createInpostShipment,
  getInpostShipmentData,
  getInpostShipmentLabel,
} from "@/modules/shipping/server/inpostShipments";
import { useEmulatorState } from "../../drivers/integrations/emulator";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";
import { sandboxLockerShipment } from "../../drivers/integrations/inpost";
import { asRole } from "../../support/session";

useEmulatorState();

// A paid InPost shipment cannot be cancelled: every run leaves one in the sandbox.
it("creates a shipment and fetches its PDF label", async () => {
  await asRole("ADMIN", async () => {
    const { id } = await createInpostShipment(
      await sandboxLockerShipment(`${sandboxDataPrefix()}parcel`),
    );
    await expect
      .poll(async () => (await getInpostShipmentData(id)).status, {
        timeout: 40_000,
        interval: 3_000,
      })
      .toBe("confirmed");
    const label = await getInpostShipmentLabel(id);
    expect(label.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });
}, 90_000);
