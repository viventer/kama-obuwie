import "server-only";

import { actorIdOf, readLimits } from "@/server/ai/limits";
import { aiRulesDoc } from "@/server/ai/rules";
import {
  type AiProposal,
  type AiRulesArea,
  type AiRulesVersion,
  AiRulesVersionSchema,
} from "@/server/ai/schemas";
import { imageUrl, readProposals, runningGeneration } from "@/server/ai/store";
import type {
  AiPerson,
  AiProposalState,
  AiProposalsResponse,
  AiProposalView,
  AiTask,
} from "@/server/ai/types";
import { type Actor, authorize } from "@/server/auth/permissions";
import { personOf } from "@/server/background-actions/service";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type {
  AiRulesHistoryView,
  AiRulesPageView,
  DemoField,
} from "../schemas";
import { demoOf } from "./demo";
import { defaultsOf, rulesArea, rulesAreas } from "./rulesAreas";
import { AI_TASK_LABELS } from "./rulesCatalog";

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
  actor: Actor,
  area?: AiRulesArea,
): Promise<AiRulesPageView> {
  authorize(actor, "panel.access");
  const areas = rulesAreas();
  const catalog = areas.find((known) => known.area === area) ?? areas[0];
  if (!catalog) throw new Error("No AI task has rules");
  const snapshots = await adminDB.getAll(
    ...areas.map((known) => aiRulesDoc(known.area)),
  );
  const saved = new Map(
    snapshots.map((snapshot, index) => [
      areas[index].area,
      snapshot.exists ? AiRulesVersionSchema.parse(snapshot.data()) : null,
    ]),
  );
  const current = saved.get(catalog.area) ?? null;
  return {
    areas: areas.map(({ area, name }) => ({
      area,
      name,
      version: saved.get(area)?.version ?? 0,
    })),
    area: catalog.area,
    name: catalog.name,
    version: current?.version ?? 0,
    author: current && authorOf(current),
    fields: catalog.fields.map(
      ({ key, label, hint, default: value, users }) => {
        const inVersion =
          current !== null && Object.hasOwn(current.fields, key);
        return {
          key,
          label,
          hint,
          value: inVersion ? current.fields[key] : value,
          default: value,
          fromCode: current !== null && !inVersion,
          users,
        };
      },
    ),
    fixed: catalog.tasks.map((task) => ({
      name: `${AI_TASK_LABELS[task.id] ?? task.id} (${task.id})`,
      text: fixedRulesOf(task),
    })),
  };
}

/** The `system` of a task with every field replaced by `‹zasady: Label›`: what the panel cannot change. */
function fixedRulesOf(task: AiTask): string {
  if (typeof task.system === "string") return task.system;
  return task.system(
    Object.fromEntries(
      Object.entries(task.rules?.fields ?? {}).map(([key, { label }]) => [
        key,
        `‹zasady: ${label}›`,
      ]),
    ),
  );
}

/** The versions of an area, newest first, and the comparison of `version` with the current one when it is given. */
export async function getAiRulesHistory(
  actor: Actor,
  area: AiRulesArea,
  version?: number,
): Promise<AiRulesHistoryView> {
  authorize(actor, "panel.access");
  const catalog = rulesArea(area);
  if (!catalog) throw new AppError("NOT_FOUND", "Tego obszaru nie ma.");
  const { docs } = await aiRulesDoc(area).collection("versions").get();
  const versions = docs
    .map((doc) => AiRulesVersionSchema.parse(doc.data()))
    .sort((a, b) => b.version - a.version);
  const labels = new Map(catalog.fields.map(({ key, label }) => [key, label]));
  const defaults = defaultsOf(catalog);
  const contentOf = (n: number): Record<string, string> | undefined =>
    n === 0 ? defaults : versions.find((saved) => saved.version === n)?.fields;

  let compare: AiRulesHistoryView["compare"] = null;
  if (version !== undefined) {
    const chosen = contentOf(version);
    if (!chosen) throw new AppError("NOT_FOUND", "Tej wersji zasad nie ma.");
    const current = versions[0]?.fields ?? defaults;
    compare = {
      version,
      fields: catalog.fields.map(({ key, label }) => ({
        key,
        label,
        chosen: chosen[key] ?? defaults[key],
        current: current[key] ?? defaults[key],
      })),
    };
  }
  return {
    area,
    name: catalog.name,
    current: versions[0]?.version ?? 0,
    versions: [
      ...versions.map((saved) => ({
        version: saved.version,
        author: authorOf(saved),
        note: saved.note,
        changed: saved.changedFields.map((key) => labels.get(key) ?? key),
        restoredFrom: saved.restoredFrom,
      })),
      { version: 0, author: null, note: null, changed: [], restoredFrom: null },
    ],
    compare,
  };
}

const authorOf = ({ updatedByName, updatedAt }: AiRulesVersion) => ({
  name: updatedByName,
  at: updatedAt,
});
