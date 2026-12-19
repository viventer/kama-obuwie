import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createInpostReturn,
  getInpostReturn,
} from "@/integrations/inpost/returns";
import { readRefreshedAt } from "@/modules/returns/server/refresh-state";
import { requireReturn } from "@/modules/returns/server/return-document";
import { refreshParcels, sendNewCode } from "@/modules/returns/server/service";
import { fake } from "../../drivers/fakeServices";
import { connectFakeInpostGlobal } from "../../drivers/returns";
import { isolateTests } from "../../support/intTests";
import { flushRedis } from "../../support/redis";
import {
  daysAgo,
  panelUser,
  seedReturn,
  setEvents,
  spyOnLogs,
  system,
} from "./parcels";

isolateTests();

let logged: () => string;
beforeEach(async () => {
  await flushRedis();
  connectFakeInpostGlobal();
  logged = spyOnLogs();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

// The mockup returns used below: G7TVA28 expired with a code, R3VNC84 waits with a code, J4SNE17 never got a code,
// K7MPX24 has been delivered.

describe("new code", () => {
  it("makes one code for an expired return, sends the old parcel on and tracks both", async () => {
    const { id } = await seedReturn("G7TVA28");
    const [old] = (await requireReturn(id)).inpost;

    const result = await sendNewCode(panelUser, { returnId: id });
    expect(result).toEqual({ status: "CREATED", warnings: [] });

    // InPost got the customer, our order number and a date two weeks ahead, and nothing else of ours.
    expect(fake.inpostGlobal.returns).toHaveLength(1);
    const [{ request }] = fake.inpostGlobal.returns;
    expect(request).toMatchObject({
      sender: {
        email: "zofia.kot@example.com",
        phone: "+48600100212",
        firstName: "Zofia",
        lastName: "Kot",
      },
      origin: { countryCode: "PL" },
      references: { orderNumber: "G7TVA28" },
    });
    const asked = Date.parse(String(request.expirationDate)) - Date.now();
    expect(Math.abs(asked - 14 * 24 * 3_600_000)).toBeLessThan(60_000);

    const saved = await requireReturn(id);
    expect(saved.status).toBe("CREATED");
    expect(saved.inpost).toHaveLength(2);
    expect(saved.inpost[0]).toEqual(old);
    // The date is the one InPost answered with: an hour less than asked.
    expect(saved.inpost[1]).toMatchObject({
      code: "4000000001",
      trackingNumber: "RETURN1",
      expiresAt: new Date(
        Date.parse(String(request.expirationDate)) - 3_600_000,
      ).toISOString(),
    });
    expect(saved.history.at(-1)).toMatchObject({
      by: { kind: "USER" },
      text: "Nowy kod wysłany do klienta.",
    });

    // The customer used the old code after all.
    setEvents(old.trackingNumber, ["FMD.1001", 1]);
    await refreshParcels(system);
    expect((await requireReturn(id)).status).toBe("SENT");
    // And the parcel of the new one arrives at once, with the old one still reported.
    setEvents("RETURN1", ["EOL.1001", 0]);
    expect(await refreshParcels(system)).toEqual({
      checked: 1,
      changed: 1,
      delivered: ["G7TVA28"],
    });
    const delivered = await requireReturn(id);
    expect(delivered.status).toBe("DELIVERED");
    expect(delivered.inpost.map(({ sentAt }) => Boolean(sentAt))).toEqual([
      true,
      false,
    ]);
    expect(delivered.inpost[1].deliveredAt).toBeDefined();
    expect(logged()).not.toMatch(/zofia|4000000001|600100212/i);
  });

  it("gives one code for two clicks at once, and for a click right after them", async () => {
    const { id } = await seedReturn("R3VNC84");
    const clicks = await Promise.allSettled([
      sendNewCode(panelUser, { returnId: id }),
      sendNewCode(panelUser, { returnId: id }),
    ]);
    expect(clicks.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(clicks.find(({ status }) => status === "rejected")).toMatchObject({
      reason: { code: "CONFLICT" },
    });
    // The second click of a double click can come after the first has ended.
    await expect(
      sendNewCode(panelUser, { returnId: id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    expect(fake.inpostGlobal.returns).toHaveLength(1);
    expect((await requireReturn(id)).inpost).toHaveLength(2);
  });

  it("never repeats a request that got no answer, and the next click can try again", async () => {
    const { id } = await seedReturn("J4SNE17");
    fake.inpostGlobal.mode.create = "lost";
    await expect(
      sendNewCode(panelUser, { returnId: id }),
    ).rejects.toMatchObject({ code: "EXTERNAL" });

    // One request reached InPost and it made a code that we never saw. A second request would have made another one.
    expect(fake.inpostGlobal.returns).toHaveLength(1);
    const failed = await requireReturn(id);
    expect(failed).toMatchObject({
      status: "NEEDS_CHECK",
      problem: "NO_CODE",
      inpost: [],
    });
    expect(failed.history.at(-1)?.text).toBe("InPost nie wydał kodu nadania.");

    // An employee decides to try again: the failed click released the lock.
    fake.inpostGlobal.mode.create = "ok";
    const result = await sendNewCode(panelUser, { returnId: id });
    expect(result.status).toBe("CREATED");
    expect(fake.inpostGlobal.returns).toHaveLength(2);
    const saved = await requireReturn(id);
    expect(saved).toMatchObject({ status: "CREATED", problem: null });
    expect(saved.inpost.map(({ code }) => code)).toEqual(["4000000002"]);
    expect(logged()).not.toMatch(/ewelina|4000000002|600100209/i);
  });

  it("leaves a return as it was when InPost refuses or is down", async () => {
    const { id } = await seedReturn("R3VNC84");
    const before = await requireReturn(id);
    for (const mode of ["reject", "down"] as const) {
      fake.inpostGlobal.mode.create = mode;
      await expect(
        sendNewCode(panelUser, { returnId: id }),
      ).rejects.toMatchObject({ code: "EXTERNAL" });
      const saved = await requireReturn(id);
      expect(saved.status).toBe("CREATED");
      expect(saved.inpost).toEqual(before.inpost);
    }
    expect(fake.inpostGlobal.returns).toHaveLength(0);
  });

  it("is only for returns that wait for a code", async () => {
    const { id } = await seedReturn("K7MPX24");
    await expect(
      sendNewCode(panelUser, { returnId: id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      sendNewCode(panelUser, { returnId: "nobody" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(fake.inpostGlobal.returns).toHaveLength(0);
  });
});

describe("InPost client", () => {
  it("reads a return back as it was created", async () => {
    const created = await createInpostReturn({
      sender: { email: "reader@example.com", phone: "+48600100299" },
      orderNumber: "READ123",
      expiresAt: daysAgo(-14),
    });
    expect(await getInpostReturn(created.shipmentId)).toEqual(created);
    fake.inpostGlobal.mode.read = "down";
    await expect(getInpostReturn(created.shipmentId)).rejects.toMatchObject({
      code: "EXTERNAL",
    });
  });
});

describe("refreshing parcels", () => {
  it("moves a return forward whatever the order of the events, and ignores the events that mean no movement", async () => {
    const delivery = await seedReturn("R3VNC84", {
      id: "delivered-first",
      parcels: [{ trackingNumber: "T-DELIVERED" }],
    });
    const courier = await seedReturn("R3VNC84", {
      id: "courier",
      parcels: [{ trackingNumber: "T-COURIER" }],
    });
    const idle = await seedReturn("R3VNC84", {
      id: "idle",
      parcels: [{ trackingNumber: "T-IDLE" }],
    });
    // The delivery is listed before the sending. A handover, a lost parcel and a parcel that waits in a locker are no
    // delivery. A return that InPost has not heard of has no entry at all.
    setEvents("T-DELIVERED", ["EOL.1001", 1], ["FMD.1001", 2]);
    setEvents("T-COURIER", ["FMD.1002", 1]);
    setEvents("T-IDLE", ["EOL.1009", 1], ["EOL.9001", 1], ["LMD.1003", 1]);

    const result = await refreshParcels(system);
    expect(result).toEqual({
      checked: 3,
      changed: 2,
      delivered: ["R3VNC84"],
    });
    const [first, second, third] = await Promise.all(
      [delivery, courier, idle].map(({ id }) => requireReturn(id)),
    );
    expect(first.status).toBe("DELIVERED");
    expect(first.inpost[0].sentAt).toBeDefined();
    expect(first.inpost[0].deliveredAt).toBeDefined();
    expect(first.history.at(-1)).toMatchObject({
      by: { kind: "SYSTEM" },
      text: "InPost: paczka dotarła do nas.",
    });
    expect(second.status).toBe("SENT");
    expect(third.status).toBe("CREATED");
    expect(await readRefreshedAt()).not.toBeNull();
  });

  it("never moves a return back, and a late event of the other parcel only adds its date", async () => {
    const sent = await seedReturn("R3VNC84", {
      id: "sent",
      status: "SENT",
      parcels: [
        { trackingNumber: "T-A", sentAt: daysAgo(3) },
        { trackingNumber: "T-B" },
      ],
    });
    const expired = await seedReturn("G7TVA28", {
      id: "expired",
      parcels: [{ trackingNumber: "T-EXPIRED", expiresIn: -4 }],
    });
    // The second parcel is reported as sent a day after the first one went on its way.
    setEvents("T-B", ["FMD.1001", 1]);
    // A parcel that was sent on the last day and reported after the code ran out.
    setEvents("T-EXPIRED", ["FMD.1001", 5]);
    await refreshParcels(system);
    const afterSent = await requireReturn(sent.id);
    expect(afterSent.status).toBe("SENT");
    expect(afterSent.inpost[1].sentAt).toBeDefined();
    expect(afterSent.history).toHaveLength(sent.history.length);
    expect((await requireReturn(expired.id)).status).toBe("SENT");

    // The first parcel is the one that arrives. The second one is still reported as sent.
    setEvents("T-A", ["FMD.1001", 3], ["EOL.1001", 0]);
    await refreshParcels(system);
    expect((await requireReturn(sent.id)).status).toBe("DELIVERED");
  });

  it("asks for at most 10 parcels at a time", async () => {
    for (let i = 0; i < 12; i += 1) {
      await seedReturn("R3VNC84", {
        id: `many-${i}`,
        parcels: [{ trackingNumber: `T-MANY-${i}` }],
      });
      setEvents(`T-MANY-${i}`, ["FMD.1001", 1]);
    }
    // The stand-in answers 400 to a request for more than 10.
    expect(await refreshParcels(system)).toEqual({
      checked: 12,
      changed: 12,
      delivered: [],
    });
    expect((await requireReturn("many-11")).status).toBe("SENT");
  });

  it("looks for a parcel of an expired return only for 30 days after its last day", async () => {
    await seedReturn("G7TVA28", {
      id: "late",
      parcels: [{ trackingNumber: "T-LATE", expiresIn: -10 }],
    });
    await seedReturn("G7TVA28", {
      id: "forgotten",
      parcels: [{ trackingNumber: "T-FORGOTTEN", expiresIn: -40 }],
    });
    setEvents("T-LATE", ["EOL.1001", 0]);
    setEvents("T-FORGOTTEN", ["EOL.1001", 0]);
    expect((await refreshParcels(system)).checked).toBe(1);
    expect((await requireReturn("late")).status).toBe("DELIVERED");
    expect((await requireReturn("forgotten")).status).toBe("EXPIRED");
  });

  it("changes a status once when two refreshes run at the same time", async () => {
    const { id } = await seedReturn("R3VNC84", {
      parcels: [{ trackingNumber: "T-TWICE" }],
    });
    setEvents("T-TWICE", ["FMD.1001", 1]);
    const results = await Promise.all([
      refreshParcels(system),
      refreshParcels(panelUser),
    ]);
    expect(results.reduce((sum, { changed }) => sum + changed, 0)).toBe(1);
    const saved = await requireReturn(id);
    expect(saved.status).toBe("SENT");
    expect(
      saved.history.filter(({ text }) => text === "InPost: paczka nadana."),
    ).toHaveLength(1);
  });

  it("does not take a failed refresh for a done one, and needs the keys", async () => {
    const { id } = await seedReturn("R3VNC84");
    setEvents("demo-tracking-2086447159", ["FMD.1001", 1]);
    fake.inpostGlobal.mode.tracking = "down";
    await expect(refreshParcels(system)).rejects.toMatchObject({
      code: "EXTERNAL",
    });
    expect(await readRefreshedAt()).toBeNull();
    expect((await requireReturn(id)).status).toBe("CREATED");

    fake.inpostGlobal.mode.tracking = "ok";
    await refreshParcels(system);
    expect(await readRefreshedAt()).not.toBeNull();
    expect((await requireReturn(id)).status).toBe("SENT");

    vi.unstubAllEnvs();
    await expect(refreshParcels(system)).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Śledzenie paczek InPost nie jest skonfigurowane.",
    });
  });
});
