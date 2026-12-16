/**
 * The only code that touches the Redis keys of shoe bundles (spec §5). All three are replaced together by a check and
 * expire together 24 hours after it:
 *
 * - `bundles:check`: CheckSummary,
 * - `bundles:proposals`: hash. `<model key>` → the proposal, `<model key>-<part number>` → what publishing did with
 *   that part. Two fields, because a person and several workers write at the same time: a change of the proposal and the
 *   progress of its parts cannot overwrite each other.
 * - `bundles:candidates`: Candidate[].
 *
 * Who guards what:
 *
 * - This file: a write goes only to the proposals of the check it was made for, and a change of a proposal only over the
 *   version the person saw, each in one Lua script.
 * - The service, with the locks of F9 (`getActiveItems`): no change of a proposal and no new check while it is being
 *   published, one check at a time. F9 itself refuses the same part in two actions.
 *
 * A publishing that started in the same moment as a check can still find its proposals replaced. Then `savePartProgress`
 * answers false, so it must be called before anything is deleted on Allegro.
 */
import "server-only";

import { z } from "zod";
import { logError } from "@/server/errors";
import { redis } from "@/server/redis";
import {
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

const PartProgressSchema = ProposalPartSchema.pick({
  published: true,
}).extend({ sentOfferIds: ProposalPartSchema.shape.sentOfferIds.unwrap() });

/** A proposal without the progress of its parts, which has fields of its own. */
const StoredProposalSchema = ProposalSchema.extend({
  parts: z
    .array(ProposalPartSchema.omit({ sentOfferIds: true, published: true }))
    .min(1),
});

/** What a check or a change makes. A `Proposal` fits too: the progress of its parts is not taken from it. */
export type ProposalContent = Omit<
  z.input<typeof StoredProposalSchema>,
  "version" | "edited"
>;

export type StoredBundles = {
  check: CheckSummary;
  /** Every proposal of the check, also the published ones: a repeated attempt has to find what it sent. */
  proposals: Map<string, Proposal>;
  candidates: Candidate[];
};

// One script, so the three keys always come from one check.
const READ_SCRIPT = `
return {
  redis.call("GET", KEYS[1]) or "null",
  redis.call("HGETALL", KEYS[2]),
  redis.call("GET", KEYS[3]) or "null"
}
`;

/** Null when there was no check in the last 24 hours, or it was saved by another version of the panel. */
export async function readBundles(): Promise<StoredBundles | null> {
  const [check, fields, candidates] = await redis.eval<
    [],
    [unknown, unknown[], unknown]
  >(READ_SCRIPT, [CHECK_KEY, PROPOSALS_KEY, CANDIDATES_KEY], []);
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
        parts: proposal.parts.map((part) => {
          const progress = values.get(partItemKey(field, part.number));
          return {
            ...part,
            ...(progress === undefined
              ? { sentOfferIds: null, published: false }
              : PartProgressSchema.parse(progress)),
          };
        }),
      });
    }
    return {
      check: CheckSummarySchema.parse(check),
      proposals,
      candidates: z.array(CandidateSchema).parse(candidates),
    };
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    logError("bundles.read", error);
    return null;
  }
}

// KEYS: check, proposals, candidates. ARGV: seconds, check, candidates, then field and value of every proposal.
const REPLACE_SCRIPT = `
redis.call("DEL", KEYS[2])
for i = 4, #ARGV, 2 do redis.call("HSET", KEYS[2], ARGV[i], ARGV[i + 1]) end
redis.call("EXPIRE", KEYS[2], ARGV[1])
redis.call("SET", KEYS[1], ARGV[2], "EX", ARGV[1])
redis.call("SET", KEYS[3], ARGV[3], "EX", ARGV[1])
return 1
`;

/** Puts the result of a check in place of the previous one. Call it only with complete data, at the end of the check. */
export async function replaceBundles(input: {
  check: CheckSummary;
  proposals: ProposalContent[];
  candidates: Candidate[];
}): Promise<void> {
  await redis.eval(
    REPLACE_SCRIPT,
    [CHECK_KEY, PROPOSALS_KEY, CANDIDATES_KEY],
    [
      TTL_SECONDS,
      JSON.stringify(CheckSummarySchema.parse(input.check)),
      JSON.stringify(z.array(CandidateSchema).parse(input.candidates)),
      ...input.proposals.flatMap((proposal) => [
        proposal.key,
        toStored({ ...proposal, version: 1, edited: false }),
      ]),
    ],
  );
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

// KEYS: check, proposals. ARGV: check id, proposal key, field of the part, progress.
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
): Promise<boolean> {
  const saved = await redis.eval(
    PROGRESS_SCRIPT,
    [CHECK_KEY, PROPOSALS_KEY],
    [
      checkId,
      part.key,
      partItemKey(part.key, part.number),
      JSON.stringify(PartProgressSchema.parse(progress)),
    ],
  );
  return saved === 1;
}
