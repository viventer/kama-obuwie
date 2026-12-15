/**
 * Starts a test action and fixes its test data for the E2E of the "Akcje w tle" tab. The engine needs the stack's
 * Redis and local QStash, which only the app container reaches, so this runs there (see background-actions-demo.ts):
 *
 *   node --env-file=.env.local --conditions=react-server --import tsx tests/e2e/support/background-actions.ts \
 *     start <action id> <item key suffix> <author uid>
 *   ... fix <item key>
 *
 * `fix` sets `fixed: true` on the test data of an item (see test-operation.ts), so its next retry succeeds.
 */
import { assertDevStackIsIsolated } from "@/lib/devStackGuard";
import { testOperation } from "@/modules/background-actions/server/test-operation";
import { startBackgroundAction } from "@/server/background-actions/service";
import { adminDB } from "@/server/firebase";

function refuseOutsideE2eStack(): void {
  if (process.env.DEV_STACK !== "1")
    throw new Error("Refusing: run it in the app container of a dev stack.");
  assertDevStackIsIsolated();
  const database = process.env.FIRESTORE_DATABASE_ID ?? "";
  if (!/^e2e-[a-z0-9-]+$/.test(database))
    throw new Error(
      `Refusing: the stack database must match ^e2e- (got: ${database || "(default)"}).`,
    );
}

async function main(): Promise<void> {
  refuseOutsideE2eStack();
  const [command, first, second, third] = process.argv.slice(2);

  if (command === "start" && first && second && third) {
    // Two items that succeed and one with a data error, until `fix` is called for it.
    await startBackgroundAction(
      { kind: "user", userId: third, role: "ADMIN" },
      testOperation,
      {
        id: first,
        title: "Akcja testowa z jednym błędem",
        settings: { label: "Test" },
        items: [
          { key: `ok-1-${second}`, name: "Element pierwszy" },
          { key: `ok-2-${second}`, name: "Element drugi" },
          { key: `data-3-${second}`, name: "Element z błędem" },
        ],
      },
    );
  } else if (command === "fix" && first) {
    await adminDB
      .collection("backgroundActionsTest")
      .doc(first)
      .set({ fixed: true });
  } else {
    throw new Error(
      "Usage: background-actions.ts start <id> <suffix> <uid> | fix <item key>",
    );
  }
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : "Failed.");
    process.exit(1);
  },
);
