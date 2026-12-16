import { notFound } from "next/navigation";
import { getProposals } from "@/modules/ai/server/queries";
import LiveDraftCard from "@/modules/drafts/components/card/LiveDraftCard";
import { proposalKeysOf } from "@/modules/drafts/proposalKeys";
import { CARD_STAGES, type ProductDraftWithId } from "@/modules/drafts/schemas";
import { getDraftCard } from "@/modules/drafts/server/queries";
import type { StageField } from "@/modules/drafts/stages";
import type { AiState } from "@/modules/drafts/types";
import { requirePageUser } from "@/server/auth/guards";
import type { Actor } from "@/server/auth/permissions";

/** `?stage=` opens a stage. `?fix=` with a `StageField` opens the correction of one field after a publication. */
export default async function DraftPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ stage?: string; fix?: string }>;
}) {
  const actor = await requirePageUser();
  const data = await getDraftCard(actor, (await params).id);
  if (!data) notFound();
  const { stage, fix } = await searchParams;

  return (
    <LiveDraftCard
      data={data}
      ai={await readAi(actor, data.draft)}
      initialStage={CARD_STAGES.find((other) => other === stage) ?? "photos"}
      // An unknown field matches nothing, so everything stays read only.
      only={fix ? (fix as StageField) : null}
    />
  );
}

/** Here and not in the module, because only `src/app` may import the module of AI. */
async function readAi(
  actor: Actor,
  draft: ProductDraftWithId,
): Promise<AiState | null> {
  const keys = proposalKeysOf(draft);
  if (keys.length === 0) return null;
  const { proposals, limits } = await getProposals(actor, keys);
  return {
    limits,
    proposals: Object.fromEntries(
      proposals.map((proposal) => [proposal.subjectKey, proposal]),
    ),
  };
}
