import { describe, expect, it } from "vitest";
import { databaseToDelete } from "../../../scripts/devbucket/database";

const STACK = "dvb-kama-obuwie-ab12";

describe("DevBucket destroy hook", () => {
  it("deletes only the database its own stack created", () => {
    expect(databaseToDelete(STACK, `e2e-${STACK}`)).toBe(`e2e-${STACK}`);
    expect(databaseToDelete(STACK, undefined)).toBeNull();

    for (const foreign of [
      "(default)",
      "",
      "e2e-f12-zasady-ai",
      "e2e-dvb-kama-obuwie-xy99",
      `e2e-${STACK}x`,
    ])
      expect(() => databaseToDelete(STACK, foreign), foreign).toThrow(
        /Refusing/,
      );
    expect(() =>
      databaseToDelete("dvb-other-ab12", "e2e-dvb-other-ab12"),
    ).toThrow(/Refusing/);
  });
});
