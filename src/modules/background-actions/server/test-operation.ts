import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { DataError, RetryableError } from "@/server/background-actions/errors";
import type {
  ActionItem,
  BackgroundOperation,
} from "@/server/background-actions/types";
import { adminDB } from "@/server/firebase";

/**
 * An operation for tests and demos only (implementation.md §5, S1 rule 12), registered outside production. The outcome
 * comes from the item key `<kind>-<number>`, e.g. `data-3`:
 *
 * - `ok`: succeeds; `warning`: succeeds with a warning that its button settles,
 * - `transient`: always "surely not done" (429), so it ends as a transient error after 3 attempts,
 * - `data`: a data error with a fix of its own; `shared`: a data error with one fix shared by all `shared` items.
 *   Both succeed once `backgroundActionsTest/<key>` has `fixed: true`, which shows that a retry reads fresh data,
 * - `uncertain`: no answer, and `verify` cannot tell: "needs check",
 * - `number`: like `uncertain`, and "Wykonało się" needs a 6-digit number. The service knows numbers that start with
 *   1, and a number belongs to the item when it ends with the item number, e.g. 100003 for `number-3`,
 * - `slow`: succeeds after `slowMs`, or stops when the attempt runs out of time,
 * - `aborted`: the request is cut off, but `verify` finds it done.
 *
 * "Wykonało się" with a number and the warning button count their calls in `backgroundActionsTest/<key>.calls`.
 */
export const TEST_OPERATION_TYPE = "test";
export const TEST_KINDS = [
  "ok",
  "warning",
  "transient",
  "data",
  "shared",
  "uncertain",
  "number",
  "slow",
  "aborted",
] as const;
export type TestKind = (typeof TEST_KINDS)[number];

const TestSettingsSchema = z.object({
  /** Copied into every result, to show that a retry keeps the settings of the action. */
  label: z.string().min(1).max(100).default("Test"),
  slowMs: z.number().int().min(0).max(200_000).default(20_000),
});

const PANEL = "/admin-panel/background-actions";
export const TEST_DATA_COLLECTION = "backgroundActionsTest";

function parseKey(key: string): { kind: TestKind | undefined; n: number } {
  const [kind = "", n = "0"] = key.split("-");
  return {
    kind: TEST_KINDS.find((candidate) => candidate === kind),
    n: Number.parseInt(n, 10) || 0,
  };
}

async function isFixed(key: string): Promise<boolean> {
  const doc = await adminDB.collection(TEST_DATA_COLLECTION).doc(key).get();
  return doc.data()?.fixed === true;
}

/** `backgroundActionsTest/<key>.calls`: how many times a person's decision reached the service. */
async function countCall(key: string): Promise<void> {
  await adminDB
    .collection(TEST_DATA_COLLECTION)
    .doc(key)
    .set({ calls: FieldValue.increment(1) }, { merge: true });
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

const done = (item: ActionItem, label: string) => ({
  text: `${label}: wykonano ${item.name}`,
  href: PANEL,
});

export const testOperation: BackgroundOperation<typeof TestSettingsSchema> = {
  type: TEST_OPERATION_TYPE,
  label: "Operacja testowa",
  itemNoun: ["element testowy", "elementy testowe", "elementów testowych"],
  settings: TestSettingsSchema,
  parallelism: 5,
  repeatRisk: {
    text: "Jeśli to już się wykonało, powtórka wykona to drugi raz.",
    serviceLabel: "Otwórz dziennik testowy",
    serviceHref: () => PANEL,
    serviceIn: "w dzienniku testowym",
    serviceFrom: "z dziennika testowego",
  },

  async perform(item, { settings, signal }) {
    const { kind } = parseKey(item.key);
    switch (kind) {
      case "ok":
        return done(item, settings.label);
      case "warning":
        return {
          ...done(item, settings.label),
          warning: {
            text: "Wykonano, ale zostało coś do załatwienia",
            buttonLabel: "Załatw",
          },
        };
      case "transient":
        throw new RetryableError(
          "Usługa testowa jest chwilowo przeciążona (429).",
        );
      case "data":
        if (await isFixed(item.key)) return done(item, settings.label);
        throw new DataError("Brak wymaganego pola w danych testowych.", {
          key: `test-${item.key}`,
          label: "Popraw dane",
          href: PANEL,
        });
      case "shared":
        if (await isFixed(item.key)) return done(item, settings.label);
        throw new DataError("Wspólny błąd danych testowych.", {
          key: "test-shared",
          label: "Popraw wspólne dane",
          href: PANEL,
        });
      case "slow":
        await wait(settings.slowMs, signal);
        return done(item, settings.label);
      case "aborted":
        throw new DOMException("The request was cut off", "AbortError");
      default:
        // uncertain, number and unknown keys: no answer
        throw new Error("The test service did not answer");
    }
  },

  async verify(item, { settings }) {
    const { kind } = parseKey(item.key);
    if (kind === "aborted")
      return { status: "done", result: done(item, settings.label) };
    if (kind === "uncertain" || kind === "number") return { status: "unknown" };
    return { status: "not_done" };
  },

  confirmManually: {
    field: {
      label: "Numer testowy",
      format: "6 cyfr",
      pattern: "^\\d{6}$",
      hint: "Bez numeru nie połączymy wyniku z elementem.",
    },
    async confirm(item, number) {
      await countCall(item.key);
      if (!number.startsWith("1"))
        throw new DataError("Usługa testowa nie zna tego numeru.", {
          key: "test-number",
          label: "Sprawdź numer",
          href: PANEL,
        });
      if (Number.parseInt(number.slice(-3), 10) !== parseKey(item.key).n)
        throw new DataError("Ten numer dotyczy innego elementu.", {
          key: "test-number",
          label: "Sprawdź numer",
          href: PANEL,
        });
      return { text: `Numer ${number}`, href: PANEL };
    },
  },

  async resolveWarning(item) {
    await countCall(item.key);
  },
};
