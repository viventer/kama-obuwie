import { expect, it } from "vitest";
import { inpostOrganizationId } from "../../drivers/integrations/inpost";
import { sandboxGap } from "../../support/known-bug";

const shipxReady = ["INPOST_API_SHIPX", "NEXT_PUBLIC_INPOST_ORGANIZATION_ID", "NEXT_PUBLIC_INPOST_API_BASE_URL"].every(
  (name) => Boolean(process.env[name]),
);

if (!shipxReady) {
  sandboxGap("GAP-INPOST", "brak kluczy ShipX do odczytu organizacji");
} else {
  it("sandbox InPost zwraca organizację sklepu", async () => {
    expect(await inpostOrganizationId()).toBe(process.env.NEXT_PUBLIC_INPOST_ORGANIZATION_ID);
  });
}
