import { expect } from "vitest";
import {
  loginAs,
  readAllegroStatus,
  seedAllegroTokenOnlyInFirestore,
} from "../../drivers/auth";
import { knownBug } from "../../support/known-bug";

knownBug(
  "B18",
  "GET /api/allegro/status reports AL1 as true when the token is only in Firestore and Redis is empty",
  async () => {
    await seedAllegroTokenOnlyInFirestore();
    const { status, body } = await readAllegroStatus(await loginAs("ADMIN"));
    if (status !== 200)
      throw new Error(`status route returned ${status} for an ADMIN session`);
    if (body.configured?.AL1 !== true)
      throw new Error(
        "AL1 is not marked as configured, so the test does not reach the token check",
      );
    expect(body.AL1).toBe(true);
  },
);
