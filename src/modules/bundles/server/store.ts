/**
 * The only code that touches the Redis keys of proposals (spec §5); those of the automation are in automation-store.ts.
 * All three are replaced together by a check and
 * expire together 24 hours after it:
 *
 * - `bundles:check`: CheckSummary,
 * - `bundles:proposals`: hash. `<model key>` → the proposal, `<model key>-<part number>` → what publishing did with
 *   that part, `deleted-<bundle id>` → an automatic bundle that publishing deleted. Separate fields, because a person and
 *   several workers write at the same time and cannot overwrite each other.
 * - `bundles:candidates`: Candidate[].
 *
 * A run of the automation keeps its own proposals in the same three shapes under `bundles:run:<run id>:…`, only the
 * chosen ones and the candidates they need, for 35 days: "Ponów" and the button of a warning in F9 read them long after
 * the run. The functions below with a `runId` work on them, the others on the list of the panel. The id of the check of
 * a snapshot is the run id, so a forgotten `runId` finds nothing instead of touching the list of the panel.
 *
 * Who guards what:
 *
 * - This file: a write goes only to the proposals of the check it was made for, and a change of a proposal only over the
 *   version the person saw, each in one Lua script.
 *   A check replaces only the one that was on the page when it started.
 * - The service, with the locks of F9 (`getActiveItems`): no change of a proposal while it is being published or a check
 *   works, no new check while anything is being published and no publishing while a check works, one check at a time. F9
 *   itself refuses the same part in two actions.
 *
 * A publishing that started in the same moment as a check can still find its proposals replaced. Then `savePartProgress`
 * answers false, so it must be called before anything is deleted on Allegro.
 */
import "server-only";

import { z } from "zod";
import { logError } from "@/server/errors";
import { redis } from "@/server/redis";
import {
  AutomaticBundleSchema,
  type Candidate,
  CandidateSchema,
  type CheckSummary,
  CheckSummarySchema,
  type Proposal,
  ProposalPartSchema,
  ProposalSchema,
  partItemKey,
} from "../schemas";

const CHECK_KEY = "bundles:check";
const PROPOSALS_KEY = "bundles:proposals";
const CANDIDATES_KEY = "bundles:candidates";
const TTL_SECONDS = 24 * 60 * 60;
const RUN_TTL_SECONDS = 35 * 24 * 60 * 60;

type Keys = [check: string, proposals: string, candidates: string];

const keysOf = (runId?: string): Keys =>
  runId === undefined
    ? [CHECK_KEY, PROPOSALS_KEY, CANDIDATES_KEY]
    : [
        `bundles:run:${runId}:check`,
        `bundles:run:${runId}:proposals`,
        `bundles:run:${runId}:candidates`,
      ];

const PartProgressSchema = ProposalPartSchema.pick({
  published: true,
}).extend({
  sentOfferIds: ProposalPartSchema.shape.sentOfferIds.unwrap(),
  sentVersion: ProposalPartSchema.shape.sentVersion.unwrap(),
});

/** A proposal without what publishing did, which has fields of its own. */
const StoredProposalSchema = ProposalSchema.extend({
  parts: z
    .array(
      ProposalPartSchema.omit({
        sentOfferIds: true,
        sentVersion: true,
        published: true,
      }),
    )
    .min(1),
  automaticBundles: z.array(AutomaticBundleSchema.omit({ deleted: true })),
});

/** The value of `deleted-<bundle id>` when somebody else deleted it. */
const GONE = "gone";
const deletedField = (bundleId: string) => `deleted-${bundleId}`;

/** What a check or a change makes. A `Proposal` fits too: what publishing did is not taken from it. */
export type ProposalContent = Omit<
  z.input<typeof StoredProposalSchema>,
  "version" | "edited"
>;

export type StoredBundles = {
  check: CheckSummary;
  /** Every proposal of the check, also the published ones: a repeated attempt has to find what it sent. */
  proposals: Map<string, Proposal>;
  candidates: Candidate[];
  /** Ids of the automatic bundles that publishing deleted, without those that were already gone. */
  removed: string[];
};

// One script, so the three keys always come from one check.
const READ_SCRIPT = `
return {
  redis.call("GET", KEYS[1]) or "null",
  redis.call("HGETALL", KEYS[2]),
  redis.call("GET", KEYS[3]) or "null"
}
`;

/**
 * The list of the panel: null when there was no check in the last 24 hours, or it was saved by another version of the
 * panel. With `runId` the snapshot of that run: null when it has none or it has expired.
 */
export async function readBundles(
  runId?: string,
): Promise<StoredBundles | null> {
  const [check, fields, candidates] = await redis.eval<
    [],
    [unknown, unknown[], unknown]
  >(READ_SCRIPT, keysOf(runId), []);
  if (check === null) return null;

  const values = new Map<string, unknown>();
  for (let i = 0; i < fields.length; i += 2)
    values.set(String(fields[i]), fields[i + 1]);
  try {
    const proposals = new Map<string, Proposal>();
    for (const [field, value] of values) {
      if (field.includes("-")) continue;
      const proposal = StoredProposalSchema.parse(value);
      proposals.set(field, {
        ...proposal,
        automaticBundles: proposal.automaticBundles.map((bundle) => ({
          ...bundle,
          deleted: values.has(deletedField(bundle.id)),
        })),
        parts: proposal.parts.map((part) => {
          const progress = values.get(partItemKey(field, part.number));
          return {
            ...part,
            ...(progress === undefined
              ? { sentOfferIds: null, sentVersion: null, published: false }
              : PartProgressSchema.parse(progress)),
          };
        }),
      });
    }
    return {
      check: CheckSummarySchema.parse(check),
      proposals,
      candidates: z.array(CandidateSchema).parse(candidates),
      removed: [...values].flatMap(([field, value]) =>
        field.startsWith("deleted-") && value !== GONE
          ? [field.slice("deleted-".length)]
          : [],
      ),
    };
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    logError("bundles.read", error);
    return null;
  }
}

/**
 * The id of the saved check, also of one that `readBundles` cannot read any more after a change of the schemas: the next
 * check has to replace it.
 */
export async function readCheckId(): Promise<string | null> {
  const check = CheckSummarySchema.pick({ id: true }).safeParse(
    await redis.get<unknown>(CHECK_KEY),
  );
  return check.success ? check.data.id : null;
}

// KEYS: check, proposals, candidates.
// ARGV: seconds, check, candidates, check id, id of the previous check, then field and value of every proposal.
const REPLACE_SCRIPT = `
local current = redis.call("GET", KEYS[1])
if current then
  local id = cjson.decode(current).id
  if id ~= ARGV[4] and id ~= ARGV[5] then return 0 end
end
redis.call("DEL", KEYS[2])
for i = 6, #ARGV, 2 do redis.call("HSET", KEYS[2], ARGV[i], ARGV[i + 1]) end
redis.call("EXPIRE", KEYS[2], ARGV[1])
redis.call("SET", KEYS[1], ARGV[2], "EX", ARGV[1])
redis.call("SET", KEYS[3], ARGV[3], "EX", ARGV[1])
return 1
`;

/**
 * Puts the result of a check in place of `previousCheckId` (`CheckSettings`). Call it only with complete data, at the
 * end of the check. False, and nothing is changed, when a newer check is there.
 */
export async function replaceBundles(input: {
  check: CheckSummary;
  previousCheckId: string | null;
  proposals: ProposalContent[];
  candidates: Candidate[];
}): Promise<boolean> {
  const replaced = await redis.eval(
    REPLACE_SCRIPT,
    [CHECK_KEY, PROPOSALS_KEY, CANDIDATES_KEY],
    [
      TTL_SECONDS,
      JSON.stringify(CheckSummarySchema.parse(input.check)),
      JSON.stringify(z.array(CandidateSchema).parse(input.candidates)),
      input.check.id,
      input.previousCheckId ?? "",
      ...input.proposals.flatMap((proposal) => [
        proposal.key,
        toStored({ ...proposal, version: 1, edited: false }),
      ]),
    ],
  );
  return replaced === 1;
}

// KEYS: check, proposals, candidates of the run. ARGV: seconds, check, candidates, then field and value of every proposal.
const CREATE_SCRIPT = `
if redis.call("EXISTS", KEYS[1]) == 1 then return 0 end
redis.call("DEL", KEYS[2])
for i = 4, #ARGV, 2 do redis.call("HSET", KEYS[2], ARGV[i], ARGV[i + 1]) end
redis.call("EXPIRE", KEYS[2], ARGV[1])
redis.call("SET", KEYS[1], ARGV[2], "EX", ARGV[1])
redis.call("SET", KEYS[3], ARGV[3], "EX", ARGV[1])
return 1
`;

/**
 * Saves the chosen proposals of a run, `check.id` is the run id. False, and nothing is changed, when the run has a
 * snapshot already: a message delivered again goes on with it, or what was published would be forgotten.
 */
export async function createRunBundles(input: {
  check: CheckSummary;
  proposals: ProposalContent[];
  candidates: Candidate[];
}): Promise<boolean> {
  const created = await redis.eval(CREATE_SCRIPT, keysOf(input.check.id), [
    RUN_TTL_SECONDS,
    JSON.stringify(CheckSummarySchema.parse(input.check)),
    JSON.stringify(z.array(CandidateSchema).parse(input.candidates)),
    ...input.proposals.flatMap((proposal) => [
      proposal.key,
      toStored({ ...proposal, version: 1, edited: false }),
    ]),
  ]);
  return created === 1;
}

const toStored = (proposal: z.input<typeof StoredProposalSchema>): string =>
  JSON.stringify(StoredProposalSchema.parse(proposal));

// The scripts only read the stored JSON: cjson would write an empty list back as an object.
const PRELUDE = `
local check = redis.call("GET", KEYS[1])
local current = redis.call("HGET", KEYS[2], ARGV[2])
local known = check and current and cjson.decode(check).id == ARGV[1]
`;

// KEYS: check, proposals. ARGV: check id, proposal key, expected version, proposal.
const SAVE_SCRIPT = `${PRELUDE}
if not known then return "stale" end
if cjson.decode(current).version ~= tonumber(ARGV[3]) then return "conflict" end
redis.call("HSET", KEYS[2], ARGV[2], ARGV[4])
return "saved"
`;

export type SaveProposalResult =
  | { status: "saved"; version: number }
  /** Another check replaced the proposals, or they have expired. */
  | { status: "stale" }
  /** Somebody changed the proposal after `version`. */
  | { status: "conflict" };

/** Saves a change made by a person over the version they saw. The next version is marked as edited. */
export async function saveProposal(
  checkId: string,
  expectedVersion: number,
  proposal: ProposalContent,
): Promise<SaveProposalResult> {
  const version = expectedVersion + 1;
  const status = await redis.eval<
    [string, string, number, string],
    "saved" | "stale" | "conflict"
  >(
    SAVE_SCRIPT,
    [CHECK_KEY, PROPOSALS_KEY],
    [
      checkId,
      proposal.key,
      expectedVersion,
      toStored({ ...proposal, version, edited: true }),
    ],
  );
  return status === "saved" ? { status, version } : { status };
}

// KEYS: check, proposals. ARGV: check id, proposal key, field, value.
const PROGRESS_SCRIPT = `${PRELUDE}
if not known then return 0 end
redis.call("HSET", KEYS[2], ARGV[3], ARGV[4])
return 1
`;

/**
 * Saves what publishing did with one part: first `published: false` with the offers it is about to send, then
 * `published: true`. Does not change the version of the proposal. False: the proposals are no longer there.
 */
export async function savePartProgress(
  checkId: string,
  part: { key: string; number: number },
  progress: z.input<typeof PartProgressSchema>,
  runId?: string,
): Promise<boolean> {
  const [check, proposals] = keysOf(runId);
  const saved = await redis.eval(
    PROGRESS_SCRIPT,
    [check, proposals],
    [
      checkId,
      part.key,
      partItemKey(part.key, part.number),
      JSON.stringify(PartProgressSchema.parse(progress)),
    ],
  );
  return saved === 1;
}

// KEYS: check, proposals. ARGV: check id, proposal key, field. Never takes the place of our own delete.
const GONE_SCRIPT = `${PRELUDE}
if not known then return 0 end
redis.call("HSETNX", KEYS[2], ARGV[3], "${GONE}")
return 1
`;

/** A fresh read does not find a confirmed automatic bundle that this publishing did not try to delete. */
export async function markAutomaticBundleGone(
  checkId: string,
  key: string,
  bundleId: string,
  runId?: string,
): Promise<void> {
  const [check, proposals] = keysOf(runId);
  await redis.eval(
    GONE_SCRIPT,
    [check, proposals],
    [checkId, key, deletedField(bundleId)],
  );
}

/**
 * Remembers that a confirmed automatic bundle of this proposal is deleted, for every proposal of the check that has it.
 * Call it right after the delete, and when a fresh read no longer finds a bundle that an earlier attempt may have
 * deleted. False: the proposals are no longer there.
 */
export async function markAutomaticBundleDeleted(
  checkId: string,
  key: string,
  bundleId: string,
  runId?: string,
): Promise<boolean> {
  const [check, proposals] = keysOf(runId);
  const saved = await redis.eval(
    PROGRESS_SCRIPT,
    [check, proposals],
    [checkId, key, deletedField(bundleId), "1"],
  );
  return saved === 1;
}

// KEYS: check, proposals. ARGV: check id, proposal key, field, value.
const PUBLISHED_ELSEWHERE_SCRIPT = `${PRELUDE}
if not known then return 0 end
local proposal = cjson.decode(current)
if proposal.version ~= 1 or proposal.edited then return 0 end
redis.call("HSET", KEYS[2], ARGV[3], ARGV[4])
return 1
`;

/**
 * After the automation has published a part: marks the same part on the list of the panel, so it leaves the list at
 * once. Only with the same offers of the new model and never in a corrected proposal, also one corrected at this moment.
 */
export async function markPublishedOnPanelList(
  key: string,
  offerIds: string[],
  sentOfferIds: string[],
): Promise<void> {
  const stored = await readBundles();
  const same = new Set(offerIds);
  const part = stored?.proposals
    .get(key)
    ?.parts.find(
      (item) =>
        !item.published &&
        item.offerIds.length === same.size &&
        item.offerIds.every((id) => same.has(id)),
    );
  if (!stored || !part) return;
  await redis.eval(
    PUBLISHED_ELSEWHERE_SCRIPT,
    [CHECK_KEY, PROPOSALS_KEY],
    [
      stored.check.id,
      key,
      partItemKey(key, part.number),
      JSON.stringify(
        PartProgressSchema.parse({
          sentOfferIds,
          sentVersion: 1,
          published: true,
        }),
      ),
    ],
  );
}
