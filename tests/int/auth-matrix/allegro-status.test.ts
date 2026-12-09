import { describe, expect, it } from "vitest";
import { loginAs, readAllegroStatus, seedAllegroTokenOnlyInFirestore } from "../../drivers/auth";
import { knownBug } from "./known-bug";

describe("status połączenia Allegro", () => {
  knownBug(
    "B18",
    "GET /api/allegro/status zwraca AL1:true, gdy token jest w Firestore, a Redis jest pusty",
    async () => {
      await seedAllegroTokenOnlyInFirestore();
      const session = await loginAs("ADMIN");
      const { status, body } = await readAllegroStatus(session);
      if (status !== 200) {
        throw new Error(`trasa statusu zwróciła ${status} dla sesji ADMIN; test B18 nie doszedł do odczytu tokenu`);
      }
      if (body.configured?.AL1 !== true) {
        throw new Error("AL1 nie jest oznaczony jako skonfigurowany; test B18 nie sprawdza rozjazdu Firestore/Redis");
      }
      expect(body.AL1).toBe(true);
    },
  );
});
