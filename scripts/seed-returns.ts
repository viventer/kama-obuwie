/**
 * Writes the orders and returns of the F8 mockups (`tests/fixtures/returns.ts`), with dates counted from now. Running it
 * again resets them. Only for a worktree database `e2e-*` of the dev project or for the emulator.
 *
 *   npm run seed-returns
 */
import { DEV_FIREBASE_PROJECT_IDS } from "@/lib/devStackGuard";
import { adminDB } from "@/server/firebase";
import { buildMockupReturns } from "../tests/fixtures/returns";

async function main() {
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";
  const database = process.env.FIRESTORE_DATABASE_ID ?? "";
  const ownDatabase =
    DEV_FIREBASE_PROJECT_IDS.includes(project) &&
    /^e2e-[a-z0-9-]+$/.test(database);
  if (!ownDatabase && !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error(
      `Refusing: the database must be e2e-* of the dev project or the emulator (got: ${project}, ${database || "(default)"}).`,
    );
  }

  const { orders, returns } = buildMockupReturns();
  // Firestore refuses undefined values, JSON drops them.
  const plain = (data: object) => JSON.parse(JSON.stringify(data));
  const batch = adminDB.batch();
  for (const { id, ...order } of orders) {
    batch.set(adminDB.collection("orders").doc(id), plain(order));
  }
  for (const { id, ...storeReturn } of returns) {
    batch.set(adminDB.collection("returns").doc(id), plain(storeReturn));
  }
  await batch.commit();
  console.log(
    `Saved ${orders.length} orders and ${returns.length} returns in ${database || "the emulator"}.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Failed");
  process.exit(1);
});
