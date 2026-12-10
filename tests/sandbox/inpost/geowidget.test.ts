import { expect, it } from "vitest";
import { inpostGeowidgetAcceptance } from "../../drivers/integrations/inpost";

it("token geowidgetu InPost jest przyjmowany przez API punktów sandboksa", async () => {
  const result = await inpostGeowidgetAcceptance();
  expect(result.widgetStatus).not.toBe(401);
  expect(result.pointsStatus).toBe(200);
  expect(result.pointName.length).toBeGreaterThan(0);
});
