/**
 * The limits and the only code that touches the Redis keys `ai:spend:*`, `ai:calls:*` and `ai:reservations`
 * (spec §5.3). Every change of the counters is one Lua script; the plan of the scripts is in tech-notes.md §6. Money is
 * in micro-dollars. Times come from the caller, so tests control them.
 */
import "server-only";

import { addCalendarDays, getPolandDateString } from "@/lib/datetime";
import type { Actor } from "@/server/auth/permissions";
import { redis } from "@/server/redis";
import { toMicroUsd } from "./models";
import type { AiLimitScope, AiLimits, AiReservation } from "./types";
import { sumActorDay, sumMonth } from "./usage";

/** Owner decisions D3, D4 and D10. A change is a deployment. */
export const AI_LIMITS = {
  companyMonthUsd: 50,
  /** F5: an image task stops when the whole spending of the month, texts included, would pass this. */
  imagesMonthUsd: 35,
  userDayUsd: 5,
  userDayCalls: 200,
  systemDayCalls: 200,
  /** From this share of the monthly budget the panel shows what is left. */
  warnShare: 0.8,
} as const;

const SYSTEM_ID = "system";

/** As in the usage log, the reservations and the versions: a user id or "system". */
export const actorIdOf = (actor: Actor): string =>
  actor.kind === "system" ? SYSTEM_ID : actor.userId;

/** The day and month of the counters and when they start again, all in `Europe/Warsaw`. */
export function periodOf(now: Date): {
  day: string;
  month: string;
  resetsAt: AiLimits["resetsAt"];
} {
  const day = getPolandDateString(now);
  const month = day.slice(0, 7);
  // Day 1 + 31 days is always in the next month.
  const nextMonth = addCalendarDays(`${month}-01`, 31).slice(0, 7);
  return {
    day,
    month,
    resetsAt: {
      user: polishMidnight(addCalendarDays(day, 1)),
      company: polishMidnight(`${nextMonth}-01`),
    },
  };
}

/** The clocks change at 2 or 3 a.m., so at midnight the offset is +02:00 or +01:00. */
function polishMidnight(day: string): string {
  const summer = new Date(`${day}T00:00:00+02:00`);
  return (
    getPolandDateString(summer) === day
      ? summer
      : new Date(`${day}T00:00:00+01:00`)
  ).toISOString();
}

// ---------- Redis keys ----------

/** Hash: job id → AiReservation (JSON). */
const RESERVATIONS_KEY = "ai:reservations";
const MONTH_TTL_S = 40 * 24 * 60 * 60;
const DAY_TTL_S = 2 * 24 * 60 * 60;

/** Whose counters, and of which day and month. */
type Place = Pick<AiReservation, "actorId" | "day" | "month">;

/** KEYS of every script. "System" has no counter of money, only the fuse of calls. */
function keysOf({ actorId, day, month }: Place): string[] {
  const monthKey = `ai:spend:month:${month}`;
  return actorId === SYSTEM_ID
    ? [RESERVATIONS_KEY, monthKey, `ai:calls:system:${day}`]
    : [
        RESERVATIONS_KEY,
        monthKey,
        `ai:calls:user:${actorId}:${day}`,
        `ai:spend:user:${actorId}:${day}`,
      ];
}

// ---------- Lua ----------

// KEYS: reservations, spend of the month, calls of the day, spend of the day (a person only).
const PRELUDE = `
local function reply(t) return cjson.encode(t) end

-- Positions in KEYS of the counters that do not exist.
local function missing()
  local found = {}
  for i = 2, #KEYS do
    if redis.call("EXISTS", KEYS[i]) == 0 then table.insert(found, i) end
  end
  return found
end

-- Settled money and calls together with the reservations. One past its time counts in full: the call may have happened.
local function totals(actorId, day, month)
  local t = {
    company = tonumber(redis.call("GET", KEYS[2])),
    calls = tonumber(redis.call("GET", KEYS[3])),
    user = KEYS[4] and tonumber(redis.call("GET", KEYS[4])) or 0,
  }
  for _, raw in ipairs(redis.call("HVALS", KEYS[1])) do
    local r = cjson.decode(raw)
    if r.month == month then t.company = t.company + r.amountMicroUsd end
    if r.actorId == actorId and r.day == day then
      t.user = t.user + r.amountMicroUsd
      t.calls = t.calls + 1
    end
  end
  return t
end
`;

// ARGV: reservation, limit of the month, calls of the day, limit of the day, now, limit of images ("" for a text task).
const RESERVE = `${PRELUDE}
local r = cjson.decode(ARGV[1])
if redis.call("HEXISTS", KEYS[1], r.jobId) == 1 then return reply({ status = "RESERVED" }) end
local lost = missing()
if #lost > 0 then return reply({ status = "missing", keys = lost }) end
local t = totals(r.actorId, r.day, r.month)
if t.company + r.amountMicroUsd > tonumber(ARGV[2]) then return reply({ status = "LIMIT", scope = "COMPANY" }) end
if ARGV[6] ~= "" and t.company + r.amountMicroUsd > tonumber(ARGV[6]) then return reply({ status = "LIMIT", scope = "IMAGES" }) end
if t.calls + 1 > tonumber(ARGV[3]) then return reply({ status = "LIMIT", scope = "USER" }) end
if KEYS[4] and t.user + r.amountMicroUsd > tonumber(ARGV[4]) then return reply({ status = "LIMIT", scope = "USER" }) end
redis.call("HSET", KEYS[1], r.jobId, ARGV[1])
-- Reservations of a past month limit nothing any more. "2026-12" < "2027-01" also as text.
local all = redis.call("HGETALL", KEYS[1])
for i = 1, #all, 2 do
  local old = cjson.decode(all[i + 1])
  if old.month < r.month and old.expiresAt < tonumber(ARGV[5]) then redis.call("HDEL", KEYS[1], all[i]) end
end
return reply({ status = "RESERVED" })
`;

// ARGV: job id, cost, the reservation with the cost as its amount.
const SETTLE = `${PRELUDE}
-- INCRBY would create a lost counter with this cost alone, and the restoration would not correct it any more.
if #missing() > 0 then
  redis.call("HSET", KEYS[1], ARGV[1], ARGV[3])
  return reply({ status = "kept" })
end
redis.call("HDEL", KEYS[1], ARGV[1])
redis.call("INCRBY", KEYS[2], ARGV[2])
redis.call("INCRBY", KEYS[3], 1)
if KEYS[4] then redis.call("INCRBY", KEYS[4], ARGV[2]) end
return reply({ status = "settled" })
`;

// ARGV: actor id, day, month.
const READ = `${PRELUDE}
local lost = missing()
if #lost > 0 then return reply({ status = "missing", keys = lost }) end
local t = totals(ARGV[1], ARGV[2], ARGV[3])
t.status = "ok"
return reply(t)
`;

type Missing = { status: "missing"; keys: number[] };

/** The client parses the JSON of the answer by itself. */
const run = <T>(script: string, place: Place, args: Array<string | number>) =>
  redis.eval<string[], T>(script, keysOf(place), args.map(String));

/** Runs a script that needs every counter. A lost one is restored from the usage log first. */
async function runRestoring<T extends { status: string }>(
  script: string,
  place: Place,
  args: Array<string | number>,
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await run<T | Missing>(script, place, args);
    if (result.status !== "missing") return result as T;
    await restore(place, (result as Missing).keys);
  }
  throw new Error("AI counters disappear right after they are restored");
}

/** NX: another request may have restored the counter, and calls may have been added to it since. */
async function restore(place: Place, positions: number[]): Promise<void> {
  const keys = keysOf(place);
  const save = (position: number, value: number, ttl: number) =>
    positions.includes(position)
      ? redis.set(keys[position - 1], value, { nx: true, ex: ttl })
      : null;
  if (positions.includes(2)) {
    await save(2, (await sumMonth(place.month)).costMicroUsd, MONTH_TTL_S);
  }
  if (positions.includes(3) || positions.includes(4)) {
    const { calls, costMicroUsd } = await sumActorDay(place.actorId, place.day);
    await save(3, calls, DAY_TTL_S);
    await save(4, costMicroUsd, DAY_TTL_S);
  }
}

// ---------- Operations ----------

const callsLimit = (actorId: string): number =>
  actorId === SYSTEM_ID ? AI_LIMITS.systemDayCalls : AI_LIMITS.userDayCalls;

/**
 * Checks the limits and takes the place in one script. A missing counter is first restored from the usage log. A job
 * that already has its place gets RESERVED again. An image task also stops at `imagesMonthUsd` of the whole month, with
 * the reservations of every task (F5 spec §5): no second counter.
 */
export async function reserve(
  reservation: AiReservation,
  now: Date,
  kind: "text" | "image",
): Promise<{ status: "RESERVED" } | { status: "LIMIT"; scope: AiLimitScope }> {
  return runRestoring(RESERVE, reservation, [
    JSON.stringify(reservation),
    toMicroUsd(AI_LIMITS.companyMonthUsd),
    callsLimit(reservation.actorId),
    toMicroUsd(AI_LIMITS.userDayUsd),
    now.getTime(),
    kind === "image" ? toMicroUsd(AI_LIMITS.imagesMonthUsd) : "",
  ]);
}

/**
 * After a model call, also a failed one, and after its entry in the usage log: the real cost replaces the reservation,
 * in its day and month. When a counter is missing, the reservation stays with the real cost, so the cost is not lost.
 */
export async function settle(
  reservation: AiReservation,
  costMicroUsd: number,
): Promise<void> {
  await run(SETTLE, reservation, [
    reservation.jobId,
    costMicroUsd,
    JSON.stringify({ ...reservation, amountMicroUsd: costMicroUsd }),
  ]);
}

/** The model was not called: the place is free again and no call is counted. */
export async function release(reservation: AiReservation): Promise<void> {
  await redis.hdel(RESERVATIONS_KEY, reservation.jobId);
}

/** For the panel. Reservations count like money already spent. */
export async function readLimits(actor: Actor, now: Date): Promise<AiLimits> {
  const actorId = actorIdOf(actor);
  const { day, month, resetsAt } = periodOf(now);
  const totals = await runRestoring<{
    status: "ok";
    company: number;
    user: number;
    calls: number;
  }>(READ, { actorId, day, month }, [actorId, day, month]);

  const companyLimit = toMicroUsd(AI_LIMITS.companyMonthUsd);
  const imagesLimit = toMicroUsd(AI_LIMITS.imagesMonthUsd);
  const userFull =
    totals.calls >= callsLimit(actorId) ||
    totals.user >= toMicroUsd(AI_LIMITS.userDayUsd);
  return {
    user: userFull ? "LIMIT" : "OK",
    company: totals.company >= companyLimit ? "LIMIT" : "OK",
    remainingUsd:
      totals.company >= companyLimit * AI_LIMITS.warnShare
        ? Math.max(0, companyLimit - totals.company) / 1_000_000
        : null,
    images: totals.company >= imagesLimit ? "LIMIT" : "OK",
    imagesRemainingUsd:
      totals.company >= imagesLimit * AI_LIMITS.warnShare
        ? Math.max(0, imagesLimit - totals.company) / 1_000_000
        : null,
    resetsAt,
  };
}
