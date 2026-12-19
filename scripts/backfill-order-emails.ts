/**
 * Fills `buyerEmailLower` in orders from before F8, so the customer finds them in the return form by e-mail.
 * By default it only counts. It refuses any project outside the dev one, so the production run needs a decision and a
 * change here. `(default)` of the dev project is shared by the main checkout and old stacks, so writing to it needs the
 * owner's consent and one more flag.
 *
 *   npm run backfill-order-emails            # preview
 *   npm run backfill-order-emails -- --write
 *   npm run backfill-order-emails -- --write --shared-database
 */
import {
  FieldPath,
  type QueryDocumentSnapshot,
} from "firebase-admin/firestore";
import { DEV_FIREBASE_PROJECT_IDS } from "@/lib/devStackGuard";
import { adminDB } from "@/server/firebase";

const PAGE_SIZE = 300;

async function main() {
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";
  const database = process.env.FIRESTORE_DATABASE_ID || "(default)";
  const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  if (!DEV_FIREBASE_PROJECT_IDS.includes(project) && !emulator) {
    throw new Error(`Refusing: "${project}" is not the dev project.`);
  }
  const write = process.argv.includes("--write");
  if (
    write &&
    database === "(default)" &&
    !emulator &&
    !process.argv.includes("--shared-database")
  ) {
    throw new Error(
      "Refusing: (default) is shared by other dev environments. Add --shared-database only with the owner's consent.",
    );
  }

  let scanned = 0;
  let missing = 0;
  let withoutEmail = 0;
  let last: QueryDocumentSnapshot | undefined;
  for (;;) {
    let query = adminDB
      .collection("orders")
      .orderBy(FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (last) query = query.startAfter(last);
    const { docs } = await query.get();

    const batch = adminDB.batch();
    for (const doc of docs) {
      scanned += 1;
      const email: unknown = doc.get("buyer.email");
      if (typeof email !== "string" || !email) {
        withoutEmail += 1;
        continue;
      }
      const buyerEmailLower = email.toLowerCase();
      if (doc.get("buyerEmailLower") === buyerEmailLower) continue;
      missing += 1;
      // Fails when the order changed after the read, instead of writing an old e-mail.
      batch.update(
        doc.ref,
        { buyerEmailLower },
        { lastUpdateTime: doc.updateTime },
      );
    }
    if (write) await batch.commit();

    last = docs.at(-1);
    if (docs.length < PAGE_SIZE) break;
  }

  console.log(
    JSON.stringify({
      project,
      database,
      mode: write ? "written" : "preview, nothing written",
      scanned,
      missing,
      withoutEmail,
    }),
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Failed");
  process.exit(1);
});
