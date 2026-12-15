/** The usage log, the only code that touches `aiUsage` in Firestore (spec §5.2). */
import "server-only";

import type { AiUsage } from "./schemas";

export async function writeUsage(_entry: AiUsage): Promise<void> {
  throw new Error("not implemented");
}

/** For a lost counter, and for the first call of a month. */
export async function sumMonth(
  _month: string,
): Promise<{ costMicroUsd: number }> {
  throw new Error("not implemented");
}

/** For a lost counter, and for the first call of a day. `actorId` is a user id or "system". */
export async function sumActorDay(
  _actorId: string,
  _day: string,
): Promise<{ costMicroUsd: number; calls: number }> {
  throw new Error("not implemented");
}
