import { getProposals } from "@/modules/ai/server/queries";
import { getShoeColors } from "@/modules/catalog/server/queries";
import LiveDraftCard from "@/modules/drafts/components/card/LiveDraftCard";
import DraftGone from "@/modules/drafts/components/result/DraftGone";
import { fixScopeOf } from "@/modules/drafts/components/result/fixScope";
import { proposalKeysOf } from "@/modules/drafts/proposalKeys";
import { CARD_STAGES, type ProductDraftWithId } from "@/modules/drafts/schemas";
import { getDraftCard, getDraftList } from "@/modules/drafts/server/queries";
import type { AiState } from "@/modules/drafts/types";
import { modelPublication } from "@/modules/offers/server/service";
import { requirePageUser } from "@/server/auth/guards";
import type { Actor } from "@/server/auth/permissions";
import { getAction, getActionItems } from "@/server/background-actions/service";
import { logError } from "@/server/errors";

/**
 * `?stage=` opens a stage. `?fix=` opens the correction after a publication. `?action=` is the publication that the card
 * has shown: the draft goes after a success, and the same address then says what was made.
 */
export default async function DraftPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ stage?: string; fix?: string; action?: string }>;
}) {
  const actor = await requirePageUser();
  const { id } = await params;
  const { stage, fix, action } = await searchParams;
  const data = await getDraftCard(actor, id);
  if (!data) {
    const [published, { drafts }] = await Promise.all([
      action ? readPublished(action) : null,
      getDraftList(actor),
    ]);
    return <DraftGone id={id} published={published} models={drafts} />;
  }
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
      only={fix ? fixScopeOf(fix, data.draft) : null}
    />
  );
}

async function readPublished(actionId: string) {
  const action = await getAction(actionId);
  if (action?.type !== modelPublication.type || action.state !== "succeeded")
    return null;
  return { action, items: await getActionItems(actionId) };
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
