/**
 * The limits and the only code that touches the Redis keys `ai:spend:*`, `ai:calls:*` and `ai:reservations`
 * (spec §5.3). Every change of the counters is one Lua script; the plan of the scripts is in tech-notes.md §6. Money is
 * in micro-dollars. Times come from the caller, so tests control them.
 */
import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { AiLimitScope, AiLimits, AiReservation } from "./types";

/** Owner decisions D3, D4 and D10. A change is a deployment. */
export const AI_LIMITS = {
  companyMonthUsd: 50,
  userDayUsd: 5,
  userDayCalls: 200,
  systemDayCalls: 200,
  /** From this share of the monthly budget the panel shows what is left. */
  warnShare: 0.8,
} as const;

/** The day and month of the counters and when they start again, all in `Europe/Warsaw`. */
export function periodOf(_now: Date): {
  day: string;
  month: string;
  resetsAt: AiLimits["resetsAt"];
} {
  throw new Error("not implemented");
}

/**
 * Checks the limits and takes the place in one script. A missing counter is first restored from the usage log. A job
 * that already has its place gets RESERVED again.
 */
export async function reserve(
  _reservation: AiReservation,
): Promise<{ status: "RESERVED" } | { status: "LIMIT"; scope: AiLimitScope }> {
  throw new Error("not implemented");
}

/**
 * After a model call, also a failed one, and after its entry in the usage log: the real cost replaces the reservation,
 * in its day and month. When a counter is missing, the reservation stays with the real cost, so the cost is not lost.
 */
export async function settle(
  _reservation: AiReservation,
  _costMicroUsd: number,
): Promise<void> {
  throw new Error("not implemented");
}

/** The model was not called: the place is free again and no call is counted. */
export async function release(_reservation: AiReservation): Promise<void> {
  throw new Error("not implemented");
}

/** For the panel. Reservations count like money already spent. */
export async function readLimits(_actor: Actor, _now: Date): Promise<AiLimits> {
  throw new Error("not implemented");
}
