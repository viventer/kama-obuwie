import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { restoreAiRulesAction, saveAiRulesAction } from "@/modules/ai/actions";
import { getAiRulesHistory, getAiRulesPage } from "@/modules/ai/server/queries";
import { restoreAiRules, saveAiRules } from "@/modules/ai/server/rules";
import type { TextInput } from "@/modules/drafts/descriptionProposal";
import {
  advantagesTask,
  salesTask,
} from "@/modules/drafts/server/descriptionTasks";
import { titlesTask } from "@/modules/drafts/server/titlesTask";
import { aiRulesDoc } from "@/server/ai/rules";
import type { AiRulesVersion } from "@/server/ai/schemas";
import { requestProposal } from "@/server/ai/service";
import { buildTaskMessage, defineAiTask } from "@/server/ai/task";
import type { AiTask } from "@/server/ai/types";
import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  jobOf,
  money,
  panelUser,
  runTask,
  startQstash,
  stored,
  usageLog,
  viewOf,
} from "../../drivers/ai";
import { loginAs } from "../../drivers/auth";
import { fake } from "../../drivers/fakeServices";
import { isolateTests } from "../../support/intTests";
import { withRequest } from "../../support/shims/next/request-context";

const FIXED = "Reguły stałe zadania próbnego.";
const TITLES_DEFAULT = titlesTask.rules?.fields.titles.default ?? "";

/** A task of the area "Tytuły" with a schema the fake answers, so its versions are saved. */
const titled = defineAiTask({
  id: "DEMO.titled",
  feature: "DEMO",
  version: 1,
  model: "demo",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  maxOutputTokens: 100,
  rules: { area: "titles", fields: titlesTask.rules?.fields ?? {} },
  system: (rules) => `${FIXED}\n\nZasady sklepu:\n${rules.titles}`,
  build: (input: { text: string }) => ({ prompt: input.text }),
  output: () => z.object({ text: z.string() }),
});

const TEXT: TextInput = {
  request: "",
  category: "botki damskie",
  brand: "Torven",
  facts: [{ name: "Cechy", value: "ocieplane", unit: null }],
  answered: [],
  currentText: null,
  otherTexts: [],
  similarTexts: [],
  images: [],
};

let anna: Actor;
let kasia: Actor;

isolateTests();
beforeEach(async () => {
  startQstash();
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});

/** Generates once with the worker and returns what the model got as `system`. */
async function generate<Input>(
  task: AiTask<Input>,
  subjectKey: string,
  input: Input,
): Promise<string> {
  const before = fake.aiRequests.length;
  await runTask(
    jobOf(await requestProposal(anna, task, subjectKey, input)),
    task,
  );
  const sent = fake.aiRequests.slice(before);
  expect(sent).toHaveLength(1);
  const messages = sent[0].body.prompt as { role: string; content: string }[];
  return messages.find(({ role }) => role === "system")?.content ?? "";
}

const errorOf = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: unknown) =>
      error instanceof AppError ? `${error.code}: ${error.message}` : error,
  );

const versionsOf = async (area: AiRulesVersion["area"]) =>
  (await aiRulesDoc(area).collection("versions").get()).docs
    .map((doc) => doc.data() as AiRulesVersion)
    .sort((a, b) => a.version - b.version);

const saveTitles = (actor: Actor, baseVersion: number, titles: string) =>
  saveAiRules(actor, {
    area: "titles",
    baseVersion,
    fields: { titles },
    note: "",
  });

describe("rules of AI in a call", () => {
  it("sends the defaults without a saved version and the saved content after a save, and records the version used (K1, K2, K6)", async () => {
    const first = await generate(titled, "a", { text: "but" });
    expect(first).toBe(buildTaskMessage(titled, { text: "but" }).system);
    expect(first).toContain(TITLES_DEFAULT);

    await saveTitles(anna, 0, "Najwyżej dwa przymiotniki.");
    const second = await generate(titled, "b", { text: "but" });
    expect(second).toBe(
      `${FIXED}\n\nZasady sklepu:\nNajwyżej dwa przymiotniki.`,
    );

    // An empty field leaves the fixed rules.
    await saveTitles(anna, 1, "");
    expect(await generate(titled, "c", { text: "but" })).toBe(
      `${FIXED}\n\nZasady sklepu:\n`,
    );

    const versions = await Promise.all(
      ["a", "b", "c"].map(async (key) => (await stored(key)).versions[0]),
    );
    expect(versions.map(({ rulesVersion }) => rulesVersion)).toEqual([0, 1, 2]);
    const usage = (await usageLog()).sort((x, y) => x.at.localeCompare(y.at));
    expect(usage.map(({ rulesVersion }) => rulesVersion)).toEqual([0, 1, 2]);
    const logged = JSON.stringify([usage, versions]);
    expect(logged).not.toContain("przymiotniki");
  });

  it("a field missing from the saved version takes its default, and the shared field changes every text while a command field changes only its own (K3, K4)", async () => {
    const salesDefault = salesTask.rules?.fields.sales.default ?? "";
    const advantagesDefault =
      advantagesTask.rules?.fields.advantages.default ?? "";
    // A version saved before code added the field "sales".
    await aiRulesDoc("descriptions").set({
      area: "descriptions",
      version: 1,
      fields: { allTexts: "Wspólne 1", oldField: "Pole usunięte z kodu" },
      note: null,
      restoredFrom: null,
      changedFields: ["allTexts"],
      updatedBy: "someone",
      updatedByName: "Jan",
      updatedAt: new Date().toISOString(),
    } satisfies AiRulesVersion);
    const sales = await generate(salesTask, "s1", TEXT);
    expect(sales).toContain(`Zasady sklepu:\n${salesDefault}\nWspólne 1`);
    expect(sales).not.toContain("Pole usunięte z kodu");

    const page = await getAiRulesPage(anna, "descriptions");
    const fields = page.fields.map(({ key, value, fromCode }) => ({
      key,
      value: key === "allTexts" ? value : value.length > 0,
      fromCode,
    }));
    expect(fields).toContainEqual({
      key: "allTexts",
      value: "Wspólne 1",
      fromCode: false,
    });
    expect(fields).toContainEqual({
      key: "sales",
      value: true,
      fromCode: true,
    });

    await saveAiRules(anna, {
      area: "descriptions",
      baseVersion: 1,
      fields: Object.fromEntries(
        page.fields.map(({ key, value }) => [
          key,
          key === "allTexts"
            ? "Wspólne 2"
            : key === "sales"
              ? "Sprzedaż 2"
              : value,
        ]),
      ),
      note: "",
    });
    // Fields the stored version lacked are new in the history, also those saved with their default.
    expect((await versionsOf("descriptions")).at(-1)?.changedFields).toEqual(
      page.fields.map(({ key }) => key),
    );
    expect(await generate(salesTask, "s2", TEXT)).toContain(
      "Zasady sklepu:\nSprzedaż 2\nWspólne 2",
    );
    const advantages = await generate(advantagesTask, "a2", TEXT);
    expect(advantages).toContain(
      `Zasady sklepu:\n${advantagesDefault}\nWspólne 2`,
    );
    expect(advantages).not.toContain("Sprzedaż 2");
  });

  it("a version saved before F12 reads its rulesVersion as null and stays when a new version is written", async () => {
    await generate(titled, "old", { text: "but" });
    const ref = adminDB.collection("aiProposals").doc("old");
    const { versions } = (await ref.get()).data() as {
      versions: Record<string, unknown>[];
    };
    await ref.update({
      versions: versions.map(({ rulesVersion: _, ...version }) => version),
    });
    await generate(titled, "old", { text: "but" });
    expect(
      (await stored("old")).versions.map(({ n, rulesVersion }) => ({
        n,
        rulesVersion,
      })),
    ).toEqual([
      { n: 1, rulesVersion: null },
      { n: 2, rulesVersion: 0 },
    ]);
  });

  it("a failed read of the rules ends as an error without calling the model or costing anything (K5)", async () => {
    await aiRulesDoc("titles").set({ version: "broken" });
    await runTask(
      jobOf(await requestProposal(anna, titled, "k5", { text: "but" })),
      titled,
    );
    expect(fake.aiRequests).toEqual([]);
    expect((await viewOf(anna, "k5")).state).toBe("ERROR");
    expect(await usageLog()).toEqual([]);
    expect(await money(anna)).toMatchObject({ reserved: 0, reservations: 0 });
    expect((await money(anna)).spent ?? 0).toBe(0);
  });
});

describe("saving rules", () => {
  it("writes a version with its author and changed fields, refuses a stale base and accepts a repeated save (K7, K8)", async () => {
    expect(
      await saveAiRules(anna, {
        area: "titles",
        baseVersion: 0,
        fields: { titles: "Nowe" },
        note: "Mniej przymiotników",
      }),
    ).toEqual({ version: 1 });
    const [v1] = await versionsOf("titles");
    expect(v1).toMatchObject({
      area: "titles",
      version: 1,
      fields: { titles: "Nowe" },
      note: "Mniej przymiotników",
      restoredFrom: null,
      changedFields: ["titles"],
      updatedByName: "Anna",
    });
    expect((await aiRulesDoc("titles").get()).data()).toEqual(v1);

    // The same save again (a second click) is the same version; other content from the same base is a conflict.
    expect(
      await saveAiRules(anna, {
        area: "titles",
        baseVersion: 0,
        fields: { titles: "Nowe" },
        note: "Mniej przymiotników",
      }),
    ).toEqual({ version: 1 });
    const time = new Intl.DateTimeFormat("pl-PL", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Warsaw",
    }).format(new Date(v1.updatedAt));
    const conflict = `CONFLICT: Ktoś zapisał nowszą wersję (1, Anna, ${time}). Skopiuj swoje zmiany i otwórz obszar ponownie.`;
    expect(await errorOf(saveTitles(anna, 0, "Inne"))).toBe(conflict);
    expect(await errorOf(saveTitles(kasia, 0, "Nowe"))).toBe(conflict);
    expect(await versionsOf("titles")).toHaveLength(1);

    // Saving without a change is a version with no changed field.
    await saveTitles(kasia, 1, "Nowe");
    expect((await versionsOf("titles"))[1]).toMatchObject({
      version: 2,
      changedFields: [],
      note: null,
      updatedByName: "Kasia",
    });
  });

  it("two saves from the same base at once give one version and one conflict (K8)", async () => {
    const results = await Promise.all([
      errorOf(saveTitles(anna, 0, "Anna")),
      errorOf(saveTitles(kasia, 0, "Kasia")),
    ]);
    expect(results.filter((result) => result === null)).toHaveLength(1);
    expect(results.filter((result) => result !== null)).toEqual([
      expect.stringMatching(/^CONFLICT: Ktoś zapisał nowszą wersję \(1, /),
    ]);
    expect(await versionsOf("titles")).toHaveLength(1);
  });

  it("VERIFIED and ADMIN save and restore through the actions, and the server refuses a field too long or not of the area (K9, K12)", async () => {
    const call = async (
      role: "VERIFIED" | "ADMIN",
      action: () => Promise<unknown>,
    ) => withRequest({ cookies: (await loginAs(role)).cookies }, action);
    const save =
      (titles: string, baseVersion = 0, extra = {}) =>
      () =>
        saveAiRulesAction({
          area: "titles",
          baseVersion,
          fields: { titles, ...extra },
          note: "",
        });
    expect(await call("VERIFIED", save("x".repeat(6001)))).toEqual({
      ok: false,
      error: {
        code: "INVALID",
        message: "Pole „Tytuły” ma 6001 znaków, najwyżej 6000.",
      },
    });
    const invalid = {
      ok: false,
      error: { code: "INVALID", message: "Nieprawidłowe dane." },
    };
    expect(await call("VERIFIED", save("x", 0, { other: "y" }))).toEqual(
      invalid,
    );
    expect(
      await call("VERIFIED", () =>
        saveAiRulesAction({
          area: "replies",
          baseVersion: 0,
          fields: {},
          note: "",
        }),
      ),
    ).toEqual(invalid);
    expect(await versionsOf("titles")).toEqual([]);

    expect(await call("VERIFIED", save("x".repeat(6000)))).toMatchObject({
      ok: true,
      data: { version: 1 },
    });
    expect(
      await call("ADMIN", () =>
        restoreAiRulesAction({ area: "titles", baseVersion: 1, version: 0 }),
      ),
    ).toMatchObject({ ok: true, data: { version: 2 } });
  });

  it("restores a saved version and the defaults as new versions, keeping the ones between (K10)", async () => {
    await saveTitles(anna, 0, "Pierwsza");
    await saveTitles(anna, 1, "Druga");
    expect(
      await restoreAiRules(kasia, {
        area: "titles",
        baseVersion: 2,
        version: 1,
      }),
    ).toEqual({ version: 3 });
    expect(
      await restoreAiRules(kasia, {
        area: "titles",
        baseVersion: 3,
        version: 0,
      }),
    ).toEqual({ version: 4 });
    expect(
      (await versionsOf("titles")).map(
        ({ version, fields, note, restoredFrom, changedFields }) => ({
          version,
          titles: fields.titles === TITLES_DEFAULT ? "default" : fields.titles,
          note,
          restoredFrom,
          changedFields,
        }),
      ),
    ).toEqual([
      {
        version: 1,
        titles: "Pierwsza",
        note: null,
        restoredFrom: null,
        changedFields: ["titles"],
      },
      {
        version: 2,
        titles: "Druga",
        note: null,
        restoredFrom: null,
        changedFields: ["titles"],
      },
      {
        version: 3,
        titles: "Pierwsza",
        note: "Przywrócono wersję 1",
        restoredFrom: 1,
        changedFields: ["titles"],
      },
      {
        version: 4,
        titles: "default",
        note: "Przywrócono wersję z kodu",
        restoredFrom: 0,
        changedFields: ["titles"],
      },
    ]);
    expect(
      await errorOf(
        restoreAiRules(kasia, { area: "titles", baseVersion: 4, version: 9 }),
      ),
    ).toMatch(/^NOT_FOUND/);
    expect(
      await errorOf(
        restoreAiRules(kasia, { area: "titles", baseVersion: 3, version: 1 }),
      ),
    ).toMatch(/^CONFLICT/);

    const history = await getAiRulesHistory(anna, "titles", 2);
    expect(history.versions.map(({ version }) => version)).toEqual([
      4, 3, 2, 1, 0,
    ]);
    expect(history.compare).toEqual({
      version: 2,
      fields: [
        {
          key: "titles",
          label: "Tytuły",
          chosen: "Druga",
          current: TITLES_DEFAULT,
        },
      ],
    });
  });

  it("the page shows only areas with tasks, and the fixed rules with a place for each field (K13)", async () => {
    // "replies" got its tasks with F10; the page opens on the first area when none is asked for.
    const page = await getAiRulesPage(anna);
    expect(page.areas.map(({ area }) => area)).toEqual([
      "parameters",
      "titles",
      "descriptions",
      "photos",
      "replies",
    ]);
    expect(page).toMatchObject({
      area: "parameters",
      version: 0,
      author: null,
    });
    const descriptions = await getAiRulesPage(anna, "descriptions");
    expect(descriptions.fixed.map(({ name }) => name)).toContain(
      "Opis sprzedażowy (F4.sales)",
    );
    expect(descriptions.fixed[0].text).toContain(
      "Zasady sklepu:\n‹zasady: Opis sprzedażowy›\n‹zasady: Wszystkie teksty›",
    );
  });
});
