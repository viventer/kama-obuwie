import { expect, it } from "vitest";
import { sandboxGap } from "../../support/known-bug";

if (!process.env.INPOST_GEOWIDGET) {
  sandboxGap("GAP-INPOST", "brak klucza INPOST_GEOWIDGET");
} else {
  it("klucz geowidgetu InPost jest ustawiony", () => {
    expect(process.env.INPOST_GEOWIDGET).toBeTruthy();
  });
}
