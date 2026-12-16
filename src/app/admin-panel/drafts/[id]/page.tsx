import { notFound } from "next/navigation";
import { getProposals } from "@/modules/ai/server/queries";
import { getShoeColors } from "@/modules/catalog/server/queries";
import LiveDraftCard from "@/modules/drafts/components/card/LiveDraftCard";
import { proposalKeysOf } from "@/modules/drafts/proposalKeys";
import { CARD_STAGES, type ProductDraftWithId } from "@/modules/drafts/schemas";
import { getDraftCard, getDraftList } from "@/modules/drafts/server/queries";
import type { FixScope } from "@/modules/drafts/stages";
import type { AiState } from "@/modules/drafts/types";
import { requirePageUser } from "@/server/auth/guards";
import type { Actor } from "@/server/auth/permissions";
import { logError } from "@/server/errors";

/** `?stage=` opens a stage. `?fix=` with a `FixScope` opens the correction after a publication. */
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
  const [ai, { drafts }, colors] = await Promise.all([
    readAi(actor, data.draft),
    // For the column of open models.
    getDraftList(actor),
    // For "Zmień". The card works without them.
    getShoeColors(actor).catch((error) => {
      logError("drafts.card.colors", error);
      return null;
    }),
  ]);

  return (
    <LiveDraftCard
      data={data}
      ai={ai}
      models={drafts}
      colors={colors}
      initialStage={CARD_STAGES.find((other) => other === stage) ?? "photos"}
      // An unknown field matches nothing, so everything stays read only.
      only={fix ? (fix as FixScope) : null}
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
