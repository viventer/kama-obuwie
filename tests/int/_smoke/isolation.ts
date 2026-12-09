import { expect, it } from "vitest";
import { testNamespace } from "../../support/env/namespace";
import { testRedis } from "../../support/redis";

/**
 * Dowód izolacji workerów: plik zapisuje swój znacznik w Firestore i Redis, czeka aż drugi plik (w innym
 * workerze) zrobi to samo, i odczytuje go z powrotem. Współdzielony projekt/baza dałyby cudzy znacznik
 * albo brak (czyszczenie na starcie drugiego pliku).
 */
export function defineIsolationTest(label: string): void {
  it(`dane workera są odizolowane (${label}, ${testNamespace.projectId}, Redis db ${testNamespace.redisDb})`, async () => {
    const { adminDB } = await import("@/firebase/firebaseAdmin");
    const marker = `${label}-w${testNamespace.worker}`;
    expect(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID).toBe(testNamespace.projectId);

    // Start pliku wyczyścił projekt: nic po poprzednich plikach.
    expect((await adminDB.collection("iso").get()).size).toBe(0);
    expect(await testRedis().dbsize()).toBe(0);

    await adminDB.collection("iso").doc("marker").set({ marker });
    await testRedis().set("iso:marker", marker);
    await new Promise((r) => setTimeout(r, 1500));

    expect((await adminDB.collection("iso").doc("marker").get()).data()).toEqual({ marker });
    expect(await testRedis().get("iso:marker")).toBe(marker);
    expect((await adminDB.collection("iso").get()).size).toBe(1);
  });
}
