/**
 * Starts test actions and fixes test data for the E2E of the "Akcje w tle" tab. Runs in its own tsx process (like
 * prepare.ts): Playwright does not resolve the `@/` alias. `start <id>` and `fix <key>`.
 *
 * Needs the test operation and the engine of F9 (S1): the item key `<kind>-<n>` decides the outcome.
 */
import { ADMIN_UID } from "./constants";

async function main(): Promise<void> {
  const [command, argument] = process.argv.slice(2);
  if (!argument) throw new Error("Usage: background-actions.ts start|fix <id>");

  if (command === "start") {
    const { startBackgroundAction } = await import(
      "@/server/background-actions/service"
    );
    const { testOperation } = await import(
      "@/modules/background-actions/server/test-operation"
    );
    await startBackgroundAction(
      { kind: "user", userId: ADMIN_UID, role: "ADMIN" },
      testOperation,
      {
        id: argument,
        title: "Akcja testowa z jednym błędem",
        settings: { label: "Test" },
        items: [
          { key: "ok-1", name: "Element pierwszy" },
          { key: "ok-2", name: "Element drugi" },
          { key: "data-1", name: "Element z błędem" },
        ],
      },
    );
  } else if (command === "fix") {
    const { adminDB } = await import("@/server/firebase");
    await adminDB
      .collection("backgroundActionsTest")
      .doc(argument)
      .set({ fixed: true });
  } else {
    throw new Error(`Unknown command ${command}.`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Failed.");
  process.exit(1);
});
