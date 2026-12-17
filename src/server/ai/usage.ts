/** The usage log, the only code that touches `aiUsage` in Firestore (spec §5.2). */
import "server-only";

import { adminDB } from "@/server/firebase";
import { toMicroUsd } from "./models";
import { type AiUsage, AiUsageSchema } from "./schemas";

const usage = () => adminDB.collection("aiUsage");

/** One document per job, so a repeated write does not count a call twice. */
export async function writeUsage(jobId: string, entry: AiUsage): Promise<void> {
  await usage().doc(jobId).set(AiUsageSchema.parse(entry));
}

/** For a lost counter, and for the first call of a month. */
export async function sumMonth(
  month: string,
): Promise<{ costMicroUsd: number }> {
  return sumOf(usage().where("month", "==", month));
}

/** For a lost counter, and for the first call of a day. `actorId` is a user id or "system". */
export async function sumActorDay(
  actorId: string,
  day: string,
): Promise<{ costMicroUsd: number; calls: number }> {
  return sumOf(usage().where("actor", "==", actorId).where("day", "==", day));
}

/** Added here and not with `sum()`, which needs two indexes in every database (spec D13). */
async function sumOf(
  query: FirebaseFirestore.Query,
): Promise<{ costMicroUsd: number; calls: number }> {
  const { docs } = await query.select("costUsd").get();
  return {
    costMicroUsd: docs.reduce(
      (sum, doc) =>
        sum + toMicroUsd((doc.data() as Pick<AiUsage, "costUsd">).costUsd),
      0,
    ),
    calls: docs.length,
  };
}

/** A stored entry as the types say: entries written before F12 have no `rulesVersion`. */
export function storedUsage(data: FirebaseFirestore.DocumentData): AiUsage {
  const entry = data as AiUsage;
  return { ...entry, rulesVersion: entry.rulesVersion ?? null };
}
