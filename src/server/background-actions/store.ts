/**
 * The only code that touches the Redis keys of background actions (spec §5.3):
 *
 * - `bg:actions`: hash, action id → ActionSummary (JSON),
 * - `bg:items:<id>`: hash, item key → ActionItem (JSON), plus the field "@action" with the settings of the action,
 * - `bg:locks:<type>`: hash, item key → id of the action whose item is active (waiting, running or retrying) or
 *   waits for a person's check (`needs_check`): its outcome is unknown, so another action must not touch it.
 *
 * Every change of an item changes its state, the counters, the state of the action and the lock in ONE Lua script, so
 * parallel workers cannot make them disagree. The scripts follow the tables of spec §5.2 and declare every key they use.
 * Times come from the caller, so tests control them.
 */
import "server-only";

import { redis } from "@/server/redis";
import type {
  ActionItem,
  ActionSummary,
  ItemCheck,
  ItemCounts,
  ItemFix,
  ItemResult,
  ItemState,
  ItemWarning,
  NewItem,
  Person,
  RetryOutcome,
} from "./types";

export const ACTIONS_KEY = "bg:actions";
const itemsKey = (actionId: string) => `bg:items:${actionId}`;
const locksKey = (type: string) => `bg:locks:${type}`;
/** The field of `bg:items:<id>` with the settings of the action. Item keys never start with "@". */
const META_FIELD = "@action";

/** Finished, stopped and resolved actions are removed this long after their end. Failed and running ones never. */
export const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export const SYSTEM_TYPE = "system";
export const SYSTEM_PERSON: Person = { id: "system", name: "System" };
const TASK_ITEM_KEY = "task";
export const taskActionId = (taskKey: string) => `system:${taskKey}`;

const ITEM_STATES: ItemState[] = [
  "waiting",
  "running",
  "retrying",
  "succeeded",
  "warning",
  "data_error",
  "transient_error",
  "needs_check",
  "skipped",
];

export function emptyCounts(): ItemCounts {
  return Object.fromEntries(ITEM_STATES.map((state) => [state, 0])) as Record<
    ItemState,
    number
  >;
}

/** Which action and which lock hash. The scripts refuse when the stored type differs. */
export type ActionRef = { id: string; type: string };

// ---------- Lua ----------

const PRELUDE = `
local ACTIVE = { waiting = true, running = true, retrying = true }
-- States that hold the lock: active ones, and needs_check until a person decides.
local LOCKED = { waiting = true, running = true, retrying = true, needs_check = true }
local PROBLEM = { data_error = true, transient_error = true, needs_check = true, warning = true }
local META = "${META_FIELD}"

local STATES = cjson.decode('${JSON.stringify(ITEM_STATES)}')

local function reply(t) return cjson.encode(t) end
local function decode(raw) if raw then return cjson.decode(raw) end return nil end
local function getSummary(id) return decode(redis.call("HGET", KEYS[1], id)) end
local function putSummary(s) redis.call("HSET", KEYS[1], s.id, cjson.encode(s)) end
local function getItem(key) return decode(redis.call("HGET", KEYS[2], key)) end
local function putItem(item) redis.call("HSET", KEYS[2], item.key, cjson.encode(item)) end

-- cjson decodes [] into an empty table and encodes it back as {}: never store one.
local function strip(t)
  for k, v in pairs(t) do
    if type(v) == "table" and next(v) == nil then t[k] = nil end
  end
  return t
end

local function move(s, from, to)
  s.counts[from] = s.counts[from] - 1
  s.counts[to] = s.counts[to] + 1
end

-- Spec §5.2 "Stan akcji": the first matching row wins.
local function refresh(s, now)
  local c = s.counts
  local state
  if c.waiting + c.running + c.retrying > 0 then state = "running"
  elseif s.resolved then state = "resolved"
  elseif c.data_error + c.transient_error + c.needs_check + c.warning > 0 then state = "failed"
  elseif c.skipped > 0 then state = "stopped"
  else state = "succeeded" end
  -- Every change to a final state starts the retention again, e.g. failed, then settled by a person.
  if state == "running" then s.finishedAt = nil
  elseif state ~= s.state or not s.finishedAt then s.finishedAt = now end
  s.state = state
end

-- The lock of an item is held while its state is LOCKED.
local function release(s, key)
  if redis.call("HGET", KEYS[3], key) == s.id then redis.call("HDEL", KEYS[3], key) end
end

-- A lock whose action is gone (e.g. removed by hand) holds nothing.
local function heldByOther(s, key)
  local holder = redis.call("HGET", KEYS[3], key)
  if holder and holder ~= s.id and redis.call("HEXISTS", KEYS[1], holder) == 1 then return holder end
  return nil
end

-- A person settles a needs_check or warning item: claimId until deadline, without a change of state.
local function deciding(item, now)
  return not ACTIVE[item.state] and item.claimId ~= nil and (item.deadline or 0) > now
end

local function load(id, type)
  local s = getSummary(id)
  if not s or (type and s.type ~= type) then return nil end
  return s
end
`;

const script = (body: string) => `${PRELUDE}\n${body}`;

/** Saves new items and a new action. Its locks must be free. For CREATE and ADD. */
const CREATE_PARTS = `
local function appendItem(s, item, now)
  strip(item)
  item.index = s.total
  item.state = "waiting"
  item.attempts = 0
  item.updatedAt = now
  s.total = s.total + 1
  s.counts.waiting = s.counts.waiting + 1
  redis.call("HSET", KEYS[3], item.key, s.id)
  putItem(item)
end

local function create(s, items, meta, now)
  s.counts = {}
  for _, state in ipairs(STATES) do s.counts[state] = 0 end
  s.total = 0
  s.state = "running"
  s.startedAt = now
  s.progressAt = now
  for _, item in ipairs(items) do appendItem(s, item, now) end
  redis.call("HSET", KEYS[2], META, meta)
  putSummary(s)
end
`;

/** Puts an item that is not active back to `waiting` and locks it. The caller saves the summary. For RETRY and ADD. */
const START_AGAIN_PART = `
local function startAgain(s, item, by, now)
  if item.state == "needs_check" then item.decidedBy = by else item.decidedBy = nil end
  -- A manual retry starts with verify (implementation.md §5, S1 rule 10); a skipped item never started, so running it
  -- is its first run and not a retry by a person.
  local manual = item.state ~= "skipped"
  item.verifyFirst = manual
  if manual then
    item.retriedBy = by
    item.retriedAt = now
  else
    item.retriedBy = nil
    item.retriedAt = nil
  end
  move(s, item.state, "waiting")
  item.state = "waiting"
  item.attempts = 0
  item.reason = nil
  item.fix = nil
  item.warning = nil
  item.check = nil
  item.result = nil
  item.confirmedBy = nil
  item.confirmedAt = nil
  item.nextAttemptAt = nil
  item.claimId = nil
  item.deadline = nil
  item.claimedBy = nil
  item.updatedAt = now
  redis.call("HSET", KEYS[3], item.key, s.id)
  putItem(item)
end
`;

// KEYS: actions, items, locks. ARGV: new action, meta, new items, now.
const CREATE = script(`${CREATE_PARTS}
local s = strip(cjson.decode(ARGV[1]))
local existing = getSummary(s.id)
if existing then return reply({ status = "exists", summary = existing }) end
local items = cjson.decode(ARGV[3])
for _, item in ipairs(items) do
  local holder = heldByOther(s, item.key)
  if holder then
    return reply({ status = "conflict", key = item.key, name = item.name, actionId = holder })
  end
end
create(s, items, ARGV[2], tonumber(ARGV[4]))
return reply({ status = "created", summary = s })
`);

/** A retry message may come this much before its time (clocks of QStash and the app differ a little). */
const RETRY_EARLY_MS = 5_000;

// KEYS: actions, items. ARGV: id, type, key, now, deadline, claimId.
const CLAIM = script(`
local EARLY_MS = ${RETRY_EARLY_MS}
local s = load(ARGV[1], ARGV[2])
local item = s and getItem(ARGV[3])
if not item then return reply({ status = "missing" }) end
local now = tonumber(ARGV[4])
local verify = item.verifyFirst == true
if item.state == "running" then
  if item.deadline > now then return reply({ status = "busy", item = item }) end
  verify = true -- the worker died or the claim expired: the outcome is unknown
elseif item.state == "retrying" and (item.nextAttemptAt or 0) > now + EARLY_MS then
  -- A spare message (a QStash redelivery, a resend) must not shorten the wait: the message of the attempt is on its way.
  return reply({ status = "early", item = item })
elseif item.state ~= "waiting" and item.state ~= "retrying" then
  return reply({ status = "not_claimable", item = item })
end
move(s, item.state, "running")
item.state = "running"
item.deadline = tonumber(ARGV[5])
item.claimId = ARGV[6]
item.attempts = item.attempts + 1
item.verifyFirst = verify
item.nextAttemptAt = nil
item.updatedAt = now
putItem(item)
refresh(s, now)
putSummary(s)
-- The meta is passed through as stored: cjson would turn an empty array in the settings into an object.
local meta = redis.call("HGET", KEYS[2], META) or "{}"
return '{"status":"claimed","item":' .. cjson.encode(item) .. ',"summary":' .. cjson.encode(s) .. ',"meta":' .. meta .. '}'

`);

// KEYS: actions, items, locks. ARGV: id, type, key, now, outcome, guard.
const SAVE = script(`
local s = load(ARGV[1], ARGV[2])
local item = s and getItem(ARGV[3])
if not item then return reply({ status = "missing" }) end
local now = tonumber(ARGV[4])
local outcome = cjson.decode(ARGV[5])
local guard = cjson.decode(ARGV[6])
local allowed = false
if guard.states then
  -- A person's decision: the item is still in the state it was decided in, and the person claimed it.
  for _, state in ipairs(guard.states) do
    if item.state == state then allowed = item.claimId == guard.claimId end
  end
else
  allowed = item.state == "running" and item.claimId == guard.claimId
end
if not allowed then return reply({ status = "rejected", item = item }) end
move(s, item.state, outcome.state)
item.state = outcome.state
item.reason = outcome.reason
item.fix = outcome.fix
item.warning = outcome.warning
item.check = outcome.check
item.result = outcome.result
item.nextAttemptAt = outcome.nextAttemptAt
item.verifyFirst = outcome.verifyFirst
-- A person's decision ("Wykonało się", the warning button) records who made it; a worker's result clears it.
item.confirmedBy = guard.by
if guard.by then item.confirmedAt = now else item.confirmedAt = nil end
item.deadline = nil
item.claimId = nil
item.claimedBy = nil
item.updatedAt = now
if not LOCKED[item.state] then release(s, item.key) end
putItem(item)
s.progressAt = now
refresh(s, now)
putSummary(s)
return reply({ status = "saved", item = item, summary = s })
`);

// KEYS: actions, items, locks. ARGV: id, type, now, keys ("all" or a JSON array), from states, by, runSkipped.
const RETRY = script(`${START_AGAIN_PART}
local s = load(ARGV[1], ARGV[2])
if not s then return reply({ status = "missing" }) end
local now = tonumber(ARGV[3])
local everyItem = ARGV[4] == "all"
local keys = everyItem and {} or cjson.decode(ARGV[4])
local from = {}
for _, state in ipairs(cjson.decode(ARGV[5])) do from[state] = true end
local by = cjson.decode(ARGV[6])
local runSkipped = ARGV[7] == "1"

local candidates, active = {}, {}
if everyItem then
  local all = redis.call("HGETALL", KEYS[2])
  for i = 1, #all, 2 do
    if all[i] ~= META then
      local item = cjson.decode(all[i + 1])
      if from[item.state] and not deciding(item, now) then table.insert(candidates, item) end
    end
  end
else
  for _, key in ipairs(keys) do
    local item = getItem(key)
    if item and from[item.state] and not deciding(item, now) then table.insert(candidates, item)
    elseif item and deciding(item, now) then table.insert(active, { key = key, by = item.claimedBy })
    elseif item and ACTIVE[item.state] then table.insert(active, { key = key, by = item.retriedBy }) end
  end
end

for _, item in ipairs(candidates) do
  local holder = heldByOther(s, item.key)
  if holder then
    return reply({ status = "conflict", key = item.key, name = item.name, actionId = holder })
  end
end

local retried = {}
for _, item in ipairs(candidates) do
  startAgain(s, item, by, now)
  table.insert(retried, item.key)
end
if #retried > 0 then
  s.resolved = nil
  if runSkipped then s.stopped = nil end
  s.progressAt = now
  refresh(s, now)
  putSummary(s)
end
return reply({ status = "ok", retried = retried, alreadyActive = active, summary = s })
`);

// KEYS: actions, items, locks. ARGV: new action, meta, items, now, by.
const ADD = script(`${CREATE_PARTS}${START_AGAIN_PART}
-- needs_check waits for a person's decision and skipped was stopped by one: neither starts again from here.
local FINISHED = { succeeded = true, warning = true, data_error = true, transient_error = true }
local s = strip(cjson.decode(ARGV[1]))
local items = cjson.decode(ARGV[3])
local now = tonumber(ARGV[4])
local by = cjson.decode(ARGV[5])
local existing = getSummary(s.id)
-- KEYS[3] holds the locks of the given type, not those of the stored action.
if existing and existing.type ~= s.type then return reply({ status = "other_type" }) end
for _, item in ipairs(items) do
  local holder = heldByOther(s, item.key)
  if holder then
    return reply({ status = "conflict", key = item.key, name = item.name, actionId = holder })
  end
end

local started = {}
if not existing then
  create(s, items, ARGV[2], now)
  for _, item in ipairs(items) do table.insert(started, item.key) end
  return reply({ status = "ok", started = started, summary = s })
end
s = existing
for _, item in ipairs(items) do
  local stored = getItem(item.key)
  if not stored then
    appendItem(s, item, now)
    table.insert(started, item.key)
  elseif FINISHED[stored.state] and not deciding(stored, now) then
    startAgain(s, stored, by, now)
    table.insert(started, item.key)
  end
end
-- With nothing started the marks of a person stay, e.g. "resolved" on an action whose item waits for a check.
if #started > 0 then
  s.resolved = nil
  s.stopped = nil
  s.progressAt = now
  refresh(s, now)
  putSummary(s)
end
return reply({ status = "ok", started = started, summary = s })
`);

// KEYS: actions, items, locks. ARGV: id, type, now, by.
const STOP = script(`
local s = load(ARGV[1], ARGV[2])
if not s then return reply({ status = "missing" }) end
if s.state ~= "running" then return reply({ status = "not_running", summary = s }) end
local now = tonumber(ARGV[3])
local all = redis.call("HGETALL", KEYS[2])
local skipped = 0
for i = 1, #all, 2 do
  if all[i] ~= META then
    local item = cjson.decode(all[i + 1])
    -- Only items that never started (spec §10). One that may have been done (verifyFirst: an unknown outcome or a
    -- manual retry) goes on, so it is verified before anything runs again and keeps its lock.
    if (item.state == "waiting" or item.state == "retrying") and not item.verifyFirst then
      move(s, item.state, "skipped")
      item.state = "skipped"
      item.nextAttemptAt = nil
      item.updatedAt = now
      release(s, item.key)
      putItem(item)
      skipped = skipped + 1
    end
  end
end
s.stopped = { by = cjson.decode(ARGV[4]), at = now }
s.progressAt = now
refresh(s, now)
putSummary(s)
return reply({ status = "ok", skipped = skipped, summary = s })
`);

// KEYS: actions, items. ARGV: id, type, key, state, now, deadline, claimId, by.
const CLAIM_DECISION = script(`
local s = load(ARGV[1], ARGV[2])
local item = s and getItem(ARGV[3])
if not item then return reply({ status = "missing" }) end
if item.state ~= ARGV[4] then return reply({ status = "stale", item = item }) end
local now = tonumber(ARGV[5])
if deciding(item, now) then return reply({ status = "busy", by = item.claimedBy }) end
item.claimId = ARGV[7]
item.deadline = tonumber(ARGV[6])
item.claimedBy = cjson.decode(ARGV[8])
putItem(item)
return reply({ status = "claimed", item = item })
`);

// KEYS: actions, items. ARGV: key, claimId.
const RELEASE_DECISION = script(`
local item = getItem(ARGV[1])
if not item or ACTIVE[item.state] or item.claimId ~= ARGV[2] then return reply({ status = "kept" }) end
item.claimId = nil
item.deadline = nil
item.claimedBy = nil
putItem(item)
return reply({ status = "released" })
`);

// KEYS: actions. ARGV: id, now, by.
const RESOLVE = script(`
local s = getSummary(ARGV[1])
if not s then return reply({ status = "missing" }) end
if s.state ~= "failed" then return reply({ status = "invalid_state", summary = s }) end
s.resolved = { by = cjson.decode(ARGV[3]), at = tonumber(ARGV[2]) }
refresh(s, tonumber(ARGV[2]))
putSummary(s)
return reply({ status = "ok", summary = s })
`);

// KEYS: actions, items, locks. ARGV: id, cutoff.
const PURGE = script(`
local s = getSummary(ARGV[1])
if not s then return reply({ status = "missing" }) end
if s.state ~= "succeeded" and s.state ~= "stopped" and s.state ~= "resolved" then
  return reply({ status = "kept" })
end
local ended = s.finishedAt or s.startedAt
if ended > tonumber(ARGV[2]) then return reply({ status = "kept" }) end
-- A resolved action may still hold locks of items that wait for a check.
for _, key in ipairs(redis.call("HKEYS", KEYS[2])) do
  if key ~= META then release(s, key) end
end
redis.call("HDEL", KEYS[1], s.id)
redis.call("DEL", KEYS[2])
return reply({ status = "purged" })
`);

// KEYS: actions, items. ARGV: id, now, title, reason, runId, new summary, new item, attempts.
const TASK_FAILURE = script(`
local now = tonumber(ARGV[2])
local s = getSummary(ARGV[1]) or cjson.decode(ARGV[6])
local item = getItem("${TASK_ITEM_KEY}") or cjson.decode(ARGV[7])
local meta = decode(redis.call("HGET", KEYS[2], META)) or {}
if not getItem("${TASK_ITEM_KEY}") then s.counts[item.state] = s.counts[item.state] + 1 end
move(s, item.state, "transient_error")
item.state = "transient_error"
item.name = ARGV[3]
item.reason = ARGV[4]
item.attempts = tonumber(ARGV[8])
item.deadline = nil
item.claimId = nil
item.nextAttemptAt = nil
item.updatedAt = now
-- One more repeat per run, not per redelivery of the same run.
if meta.runId ~= ARGV[5] then
  s.repeats = (s.repeats or 0) + 1
  meta.runId = ARGV[5]
end
s.title = ARGV[3]
s.resolved = nil
s.progressAt = now
refresh(s, now)
s.finishedAt = now
putItem(item)
redis.call("HSET", KEYS[2], META, cjson.encode(meta))
putSummary(s)
return reply({ status = "ok", summary = s })
`);

// KEYS: actions, items. ARGV: id.
const TASK_CLEAR = script(`
local removed = redis.call("HDEL", KEYS[1], ARGV[1])
redis.call("DEL", KEYS[2])
return reply({ status = "ok", removed = removed })
`);

/** Runs a script. Results are JSON objects; the client parses JSON by itself, so a string is parsed here only as a fallback. */
async function run<T>(source: string, keys: string[], args: string[]) {
  const raw = await redis.eval<string[], unknown>(source, keys, args);
  return (typeof raw === "string" ? JSON.parse(raw) : raw) as T;
}

const json = (value: unknown) => JSON.stringify(value);

// ---------- Writes ----------

export type Conflict = {
  status: "conflict";
  key: string;
  name: string;
  actionId: string;
};

export type CreateResult =
  | { status: "created" | "exists"; summary: ActionSummary }
  | Conflict;

/** The fields of a new action given by the caller. The script sets the counters, the state and the times. */
export type NewAction = Pick<
  ActionSummary,
  "id" | "type" | "title" | "author" | "groups" | "result" | "href"
>;

/**
 * Saves a new action with its items and locks them: the items wait, in the given order, the action runs. An item
 * locked by another action: `conflict` and nothing is saved. The same id again: `exists` with the stored summary,
 * whatever the input.
 */
export async function createActionRecord(input: {
  action: NewAction;
  items: NewItem[];
  settings: unknown;
  now: number;
}): Promise<CreateResult> {
  const { action, items, settings, now } = input;
  assertItems(items);
  return run<CreateResult>(
    CREATE,
    [ACTIONS_KEY, itemsKey(action.id), locksKey(action.type)],
    [json(action), json({ settings }), json(items), String(now)],
  );
}

function assertItems(items: NewItem[]): void {
  const keys = new Set(items.map((item) => item.key));
  if (items.length === 0 || keys.size !== items.length)
    throw new Error("An action needs items with unique keys");
  if (items.some((item) => item.key.startsWith("@")))
    throw new Error('An item key must not start with "@"');
}

export type AddResult =
  /** `started`: the keys of new and restarted items, the only ones that need a message. */
  { status: "ok"; started: string[]; summary: ActionSummary } | Conflict;

/**
 * Creates the action like `createActionRecord`, or adds to the stored one, which keeps its author, title and settings:
 * new items wait at the end, finished ones wait again as after a manual retry. Active, skipped and `needs_check` items
 * and those that a person settles right now stay as they are. When something started, the "resolved" and "stopped" marks
 * go. An item locked by another action: `conflict` and nothing changes.
 */
export async function addItemsToAction(input: {
  action: NewAction;
  items: NewItem[];
  settings: unknown;
  by: Person;
  now: number;
}): Promise<AddResult> {
  const { action, items, settings, by, now } = input;
  assertItems(items);
  const result = await run<AddResult | { status: "other_type" }>(
    ADD,
    [ACTIONS_KEY, itemsKey(action.id), locksKey(action.type)],
    [json(action), json({ settings }), json(items), String(now), json(by)],
  );
  if (result.status === "other_type")
    throw new Error(`Action ${action.id} is not of type ${action.type}`);
  if (result.status === "conflict") return result;
  // cjson encodes an empty Lua table as an object.
  return { ...result, started: asArray(result.started) };
}

export type ClaimResult =
  | {
      status: "claimed";
      item: ActionItem;
      summary: ActionSummary;
      settings: unknown;
    }
  /** `running` with a deadline in the future: another worker has it. */
  | { status: "busy"; item: ActionItem }
  /** `retrying` before its `nextAttemptAt`: the wait between attempts holds whatever message comes. */
  | { status: "early"; item: ActionItem }
  /** Already finished, skipped or failed. */
  | { status: "not_claimable"; item: ActionItem }
  | { status: "missing" };

/**
 * Takes an item for one attempt: `waiting`, `retrying` whose time has come, or `running` past its deadline (then
 * `verifyFirst` is set, because the previous outcome is unknown). Saves the intent: state `running`, `deadline` and `claimId`.
 */
export async function claimItem(
  ref: ActionRef,
  key: string,
  claim: { now: number; deadline: number; claimId: string },
): Promise<ClaimResult> {
  const result = await run<
    | Exclude<ClaimResult, { status: "claimed" }>
    | {
        status: "claimed";
        item: ActionItem;
        summary: ActionSummary;
        meta: { settings?: unknown };
      }
  >(
    CLAIM,
    [ACTIONS_KEY, itemsKey(ref.id)],
    [
      ref.id,
      ref.type,
      key,
      String(claim.now),
      String(claim.deadline),
      claim.claimId,
    ],
  );
  if (result.status !== "claimed") return result;
  const { meta, ...claimed } = result;
  return { ...claimed, settings: meta.settings };
}

/** The new state of an item and its outcome fields. They replace the old ones as a whole. */
export type ItemOutcome = {
  state: Exclude<ItemState, "waiting" | "running" | "skipped">;
  reason?: string;
  fix?: ItemFix;
  warning?: ItemWarning;
  check?: ItemCheck;
  result?: ItemResult;
  /** `retrying` only. */
  nextAttemptAt?: number;
  /** `retrying` after an unknown outcome. */
  verifyFirst?: boolean;
};

/**
 * A worker saves only its own claim. A decision of a person names the states it applies to, who made it and the claim
 * from `claimDecision`.
 */
export type SaveGuard =
  | { claimId: string }
  | { states: ItemState[]; by: Person; claimId: string };

export type SaveResult =
  | { status: "saved"; item: ActionItem; summary: ActionSummary }
  /** The item is no longer in the state the guard expects: nothing changed. */
  | { status: "rejected"; item: ActionItem }
  | { status: "missing" };

/** Saves the outcome of an attempt or of a decision. A state other than active or `needs_check` releases the lock. */
export function saveItemResult(
  ref: ActionRef,
  key: string,
  outcome: ItemOutcome,
  guard: SaveGuard,
  now: number,
): Promise<SaveResult> {
  return run<SaveResult>(
    SAVE,
    [ACTIONS_KEY, itemsKey(ref.id), locksKey(ref.type)],
    [ref.id, ref.type, key, String(now), json(outcome), json(guard)],
  );
}

export type DecisionClaim =
  | { status: "claimed"; item: ActionItem }
  /** Another person settles the item right now. */
  | { status: "busy"; by?: Person }
  /** The item is no longer in the expected state. */
  | { status: "stale"; item: ActionItem }
  | { status: "missing" };

/** The final states that a person, or the feature with a proof, can turn into a success. */
export type SettledState =
  | "needs_check"
  | "warning"
  | "data_error"
  | "transient_error";

/**
 * Before a person's decision calls the service ("Wykonało się", the warning button) or `settleItem` closes a failure: the item in `state` is claimed
 * until `deadline`, so a second click of anyone gets `busy` and the service is called once. The state does not change.
 */
export function claimDecision(
  ref: ActionRef,
  key: string,
  state: SettledState,
  claim: { now: number; deadline: number; claimId: string; by: Person },
): Promise<DecisionClaim> {
  return run<DecisionClaim>(
    CLAIM_DECISION,
    [ACTIONS_KEY, itemsKey(ref.id)],
    [
      ref.id,
      ref.type,
      key,
      state,
      String(claim.now),
      String(claim.deadline),
      claim.claimId,
      json(claim.by),
    ],
  );
}

/** The service refused the decision: the item can be settled again at once. */
export async function releaseDecision(
  ref: ActionRef,
  key: string,
  claimId: string,
): Promise<void> {
  await run(RELEASE_DECISION, [ACTIONS_KEY, itemsKey(ref.id)], [key, claimId]);
}

export type RetryResult =
  | ({ status: "ok"; summary: ActionSummary } & RetryOutcome)
  | Conflict
  | { status: "missing" };

/**
 * Starts items again: those of `keys` (or of the whole action with "all") that are in one of the `from` states become
 * `waiting` with attempts from 0, locked again and marked with who retried. From `needs_check` it also records who
 * decided. Removes the "resolved" mark. An item locked by another existing action: `conflict` and nothing changes.
 * Items of `keys` that are already active, or that a person settles right now, come back in `alreadyActive`.
 */
export async function retryItems(
  ref: ActionRef,
  input: {
    /** An empty array retries nothing. */
    keys: string[] | "all";
    from: ItemState[];
    by: Person;
    now: number;
    /** "Uruchom pominięte": also removes the "stopped" mark. */
    runSkipped?: boolean;
  },
): Promise<RetryResult> {
  if (ref.type === SYSTEM_TYPE)
    throw new Error("An automatic task is run again by its SystemTask");
  const result = await run<RetryResult>(
    RETRY,
    [ACTIONS_KEY, itemsKey(ref.id), locksKey(ref.type)],
    [
      ref.id,
      ref.type,
      String(input.now),
      input.keys === "all" ? "all" : json(input.keys),
      json(input.from),
      json(input.by),
      input.runSkipped ? "1" : "0",
    ],
  );
  if (result.status !== "ok") return result;
  // cjson encodes an empty Lua table as an object.
  return {
    ...result,
    retried: asArray(result.retried),
    alreadyActive: asArray(result.alreadyActive),
  };
}

const asArray = <T>(value: T[]): T[] => (Array.isArray(value) ? value : []);

export type StopResult =
  | { status: "ok"; skipped: number; summary: ActionSummary }
  | { status: "not_running"; summary: ActionSummary }
  | { status: "missing" };

/**
 * "Zatrzymaj": waiting and retrying items that never started become skipped. Running items and those that start with
 * `verify` go on, with their locks.
 */
export function stopActionItems(
  ref: ActionRef,
  by: Person,
  now: number,
): Promise<StopResult> {
  return run<StopResult>(
    STOP,
    [ACTIONS_KEY, itemsKey(ref.id), locksKey(ref.type)],
    [ref.id, ref.type, String(now), json(by)],
  );
}

export type ResolveResult =
  | { status: "ok" | "invalid_state"; summary: ActionSummary }
  | { status: "missing" };

/** "Oznacz jako załatwione": only a failed action. Changes no item. */
export function markActionResolved(
  actionId: string,
  by: Person,
  now: number,
): Promise<ResolveResult> {
  return run<ResolveResult>(
    RESOLVE,
    [ACTIONS_KEY],
    [actionId, String(now), json(by)],
  );
}

/** Removes succeeded, stopped and resolved actions that ended more than 7 days ago, with their locks. Returns their ids. */
export async function purgeOldActions(now: number): Promise<string[]> {
  const cutoff = now - RETENTION_MS;
  const purged: string[] = [];
  for (const summary of await readSummaries()) {
    const ended = summary.finishedAt ?? summary.startedAt;
    if (summary.state === "running" || summary.state === "failed") continue;
    if (ended > cutoff) continue;
    const result = await run<{ status: string }>(
      PURGE,
      [ACTIONS_KEY, itemsKey(summary.id), locksKey(summary.type)],
      [summary.id, String(cutoff)],
    );
    if (result.status === "purged") purged.push(summary.id);
  }
  return purged;
}

/**
 * One failed entry per automatic task (spec §3.6): created on the first failure, updated by the next ones. `repeats`
 * grows once per `runId`, so a redelivered message of the same run does not count twice. The item keeps the
 * `attempts` of the last report.
 */
export function recordTaskFailure(
  taskKey: string,
  failure: { title: string; reason: string; runId: string; attempts: number },
  now: number,
): Promise<{ status: "ok"; summary: ActionSummary }> {
  const id = taskActionId(taskKey);
  const summary: ActionSummary = {
    id,
    type: SYSTEM_TYPE,
    title: failure.title,
    author: SYSTEM_PERSON,
    startedAt: now,
    progressAt: now,
    state: "failed",
    counts: emptyCounts(),
    total: 1,
    repeats: 0,
  };
  const item: ActionItem = {
    key: TASK_ITEM_KEY,
    index: 0,
    name: failure.title,
    state: "transient_error",
    attempts: 0,
    updatedAt: now,
  };
  return run(
    TASK_FAILURE,
    [ACTIONS_KEY, itemsKey(id)],
    [
      id,
      String(now),
      failure.title,
      failure.reason,
      failure.runId,
      json(summary),
      json(item),
      String(failure.attempts),
    ],
  );
}

/** A successful run removes the entry of the task. */
export async function clearTask(taskKey: string): Promise<void> {
  const id = taskActionId(taskKey);
  await run(TASK_CLEAR, [ACTIONS_KEY, itemsKey(id)], [id]);
}

// ---------- Reads ----------

/** Every action, newest first. One command. */
export async function readSummaries(): Promise<ActionSummary[]> {
  const all = await redis.hgetall<Record<string, ActionSummary>>(ACTIONS_KEY);
  return Object.values(all ?? {}).sort((a, b) => b.startedAt - a.startedAt);
}

export async function readSummary(
  actionId: string,
): Promise<ActionSummary | null> {
  return redis.hget<ActionSummary>(ACTIONS_KEY, actionId);
}

/** The items of an action in their starting order. */
export async function readItems(actionId: string): Promise<ActionItem[]> {
  const all = await redis.hgetall<Record<string, ActionItem>>(
    itemsKey(actionId),
  );
  return Object.entries(all ?? {})
    .filter(([key]) => key !== META_FIELD)
    .map(([, item]) => item)
    .sort((a, b) => a.index - b.index);
}

/** The settings chosen when the action started. */
export async function readSettings(actionId: string): Promise<unknown> {
  const meta = await redis.hget<{ settings?: unknown }>(
    itemsKey(actionId),
    META_FIELD,
  );
  return meta?.settings;
}

/** item key → action id, for the items of a type that are active or wait for a check. */
export async function readLocks(type: string): Promise<Record<string, string>> {
  const all = await redis.hgetall<Record<string, unknown>>(locksKey(type));
  return Object.fromEntries(
    Object.entries(all ?? {}).map(([key, id]) => [key, String(id)]),
  );
}
