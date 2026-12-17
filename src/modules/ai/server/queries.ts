import "server-only";

import { actorIdOf, readLimits } from "@/server/ai/limits";
import type { AiProposal, AiRulesArea } from "@/server/ai/schemas";
import { imageUrl, readProposals, runningGeneration } from "@/server/ai/store";
import type {
  AiPerson,
  AiProposalState,
  AiProposalsResponse,
  AiProposalView,
} from "@/server/ai/types";
import { type Actor, authorize } from "@/server/auth/permissions";
import { personOf } from "@/server/background-actions/service";
import type {
  AiRulesHistoryView,
  AiRulesPageView,
  DemoField,
} from "../schemas";
import { demoOf } from "./demo";

/**
 * The state of AI fields: for a page of a feature, and the body of `GET /api/ai/proposals`. One view for every key, in
 * the same order; a key without proposals is NONE.
 */
export async function getProposals(
  actor: Actor,
  subjectKeys: string[],
): Promise<AiProposalsResponse> {
  authorize(actor, "panel.access");
  const now = new Date();
  const [stored, limits] = await Promise.all([
    readProposals(subjectKeys),
    readLimits(actor, now),
  ]);
  const proposals = await Promise.all(
    subjectKeys.map((key, index) => viewOf(key, stored[index], now)),
  );
  return { proposals, limits };
}

async function viewOf(
  subjectKey: string,
  proposal: AiProposal | null,
  now: Date,
): Promise<AiProposalView> {
  const running = runningGeneration(proposal, now);
  const versions = proposal?.versions ?? [];
  const accepted = proposal?.accepted ?? null;
  const newest = versions.at(-1);
  const current =
    newest && accepted && newest.createdAt <= accepted.at
      ? accepted.n
      : (newest?.n ?? null);

  return {
    subjectKey,
    state: stateOf(),
    versions: await Promise.all(
      versions.map(async (version) => ({
        n: version.n,
        output: version.output,
        imageUrl: version.imagePath
          ? await imageUrl(version.imagePath, now)
          : null,
        instruction: version.instruction,
        by: await person(version.createdBy),
        createdAt: version.createdAt,
      })),
    ),
    current,
    accepted: accepted && { ...accepted, by: await person(accepted.by) },
    instruction: running?.instruction ?? null,
  };

  function stateOf(): AiProposalState {
    if (running) return running.instruction === null ? "GENERATING" : "FIXING";
    // A generation past its time: its worker died or its message was lost.
    if (proposal?.generating || proposal?.error) return "ERROR";
    if (current === null) return "NONE";
    return current === accepted?.n ? "ACCEPTED" : "PROPOSAL";
  }
}

const NAME_TTL_MS = 10 * 60_000;
const names = new Map<string, { person: Promise<AiPerson>; until: number }>();

/** Kept in memory: the panel reads the state every 2 s and the names hardly ever change. */
function person(id: string): Promise<AiPerson> {
  const known = names.get(id);
  if (known && known.until > Date.now()) return known.person;
  const read = personOf(
    id === actorIdOf({ kind: "system", name: "qstash" })
      ? { kind: "system", name: "qstash" }
      : { kind: "user", userId: id, role: "VERIFIED" },
  );
  names.set(id, { person: read, until: Date.now() + NAME_TTL_MS });
  // A failed read must not stay for 10 minutes.
  read.catch(() => names.delete(id));
  return read;
}

/** The field of the test page for this person. Only outside production. */
export async function getDemoField(actor: Actor): Promise<DemoField> {
  const { ref, subjectKey } = demoOf(actor);
  const data = (await ref.get()).data();
  return { subjectKey, text: data?.text ?? "", note: data?.note ?? "" };
}

/**
 * One area of "Ustawienia › Zasady AI" (F12 spec §6.4): the areas with tasks in the registry, the current version or
 * the one from code, the fields with their defaults, and the fixed rules of every task of the area. Without `area`, or
 * for an area without tasks, the first area that has them; `view.area` says which one it is.
 */
export async function getAiRulesPage(
  _actor: Actor,
  _area?: AiRulesArea,
): Promise<AiRulesPageView> {
  throw new Error("not implemented");
}

/** The versions of an area, newest first, and the comparison of `version` with the current one when it is given. */
export async function getAiRulesHistory(
  _actor: Actor,
  _area: AiRulesArea,
  _version?: number,
): Promise<AiRulesHistoryView> {
  throw new Error("not implemented");
}
