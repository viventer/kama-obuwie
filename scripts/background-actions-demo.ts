/**
 * Zleca akcję w tle z operacją testową (F9, implementation.md §5, S1 zasada 12): dane do sprawdzania zakładki,
 * wskaźnika i silnika. Działa tylko w kontenerze aplikacji lokalnego stacka z własną bazą `e2e-*`.
 *
 *   docker compose -p <projekt stacka> exec app npm run background-actions-demo -- --author <uid> \
 *     [--items ok:5,transient:1,data:2,shared:3,uncertain:1,number:1,slow:2,aborted:1,warning:1] \
 *     [--title "Akcja testowa"] [--label Test] [--slow-ms 20000] [--groups 3]
 *
 * Rodzaje elementów opisuje `src/modules/background-actions/server/test-operation.ts`. Autor to dokument `users`
 * z rolą VERIFIED albo ADMIN.
 */
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { assertDevStackIsIsolated } from "@/lib/devStackGuard";
import {
  TEST_KINDS,
  type TestKind,
  testOperation,
} from "@/modules/background-actions/server/test-operation";
import { startBackgroundAction } from "@/server/background-actions/service";
import { adminDB } from "@/server/firebase";

const DEFAULT_ITEMS =
  "ok:5,transient:1,data:2,shared:3,uncertain:1,number:1,slow:2,aborted:1,warning:1";

function refuseOutsideLocalStack(): void {
  if (process.env.DEV_STACK !== "1")
    throw new Error(
      "Refusing: run it in the app container of a local dev stack (DEV_STACK=1).",
    );
  assertDevStackIsIsolated();
  const database = process.env.FIRESTORE_DATABASE_ID ?? "";
  if (!/^e2e-[a-z0-9-]+$/.test(database))
    throw new Error(
      `Refusing: the stack database must match ^e2e- (got: ${database || "(default)"}).`,
    );
}

function parseItems(spec: string): Array<{ kind: TestKind; count: number }> {
  return spec.split(",").map((part) => {
    const [name = "", count = "1"] = part.split(":");
    const kind = TEST_KINDS.find((candidate) => candidate === name.trim());
    const n = Number.parseInt(count, 10);
    if (!kind || !(n > 0))
      throw new Error(
        `Bad item "${part}". Kinds: ${TEST_KINDS.join(", ")}, e.g. ok:3`,
      );
    return { kind, count: n };
  });
}

async function main() {
  refuseOutsideLocalStack();
  const { values } = parseArgs({
    options: {
      author: { type: "string" },
      items: { type: "string", default: DEFAULT_ITEMS },
      title: { type: "string", default: "Akcja testowa" },
      label: { type: "string", default: "Test" },
      "slow-ms": { type: "string", default: "20000" },
      groups: { type: "string", default: "0" },
    },
  });
  if (!values.author) throw new Error("Pass --author <users document id>.");
  const user = (
    await adminDB.collection("users").doc(values.author).get()
  ).data();
  const role = user?.role;
  if (role !== "VERIFIED" && role !== "ADMIN")
    throw new Error(
      "The author must be a users document with role VERIFIED or ADMIN.",
    );

  // A suffix per run: items waiting for a check keep their lock, so the next run must not reuse their keys.
  const run = randomUUID().slice(0, 4);
  const groupCount = Number.parseInt(values.groups, 10) || 0;
  const groups = Array.from(
    { length: groupCount },
    (_, index) => `Kolor ${index + 1}`,
  );
  let n = 0;
  const items = parseItems(values.items).flatMap(({ kind, count }) =>
    Array.from({ length: count }, () => {
      n += 1;
      return {
        key: `${kind}-${n}-${run}`,
        name: `${kind} ${n}`,
        description: `Element testowy: ${kind}`,
        href: "/admin-panel/background-actions",
        ...(groups.length > 0 ? { group: groups[n % groups.length] } : {}),
      };
    }),
  );

  const summary = await startBackgroundAction(
    { kind: "user", userId: values.author, role },
    testOperation,
    {
      id: randomUUID(),
      title: values.title,
      items,
      settings: {
        label: values.label,
        slowMs: Number.parseInt(values["slow-ms"], 10),
      },
      ...(groups.length > 0 ? { groups } : {}),
      result: {
        verb: "Pobierz",
        noun: ["wynik", "wyniki", "wyników"],
        href: "/admin-panel/background-actions",
      },
    },
  );
  console.log(
    `Started ${summary.id} with ${items.length} items by ${summary.author.name}.`,
  );
  for (const item of items.filter((i) => i.key.startsWith("number-"))) {
    const number = item.key.split("-")[1] ?? "0";
    console.log(
      `"Wykonało się" for ${item.name}: 1${number.padStart(5, "0")} is accepted, 2${number.padStart(5, "0")} is unknown.`,
    );
  }
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
