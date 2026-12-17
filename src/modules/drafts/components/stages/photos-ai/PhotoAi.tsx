"use client";

import { CircleAlert, LoaderCircle, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAiProposal } from "@/modules/ai/hooks/useAiProposal";
import { useFirstRead } from "@/modules/ai/hooks/useFirstRead";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import { generatePhotoAction } from "@/modules/drafts/actions";
import { variantName } from "@/modules/drafts/colors";
import {
  defaultShoeText,
  type PhotoKind,
  photoSubjectKey,
  sameShotBase,
} from "@/modules/drafts/photoProposal";
import type { DraftColor } from "@/modules/drafts/schemas";
import { sizesOf } from "@/modules/drafts/stages";
import type { AiState } from "@/modules/drafts/types";
import type { AiVersionView } from "@/server/ai/types";
import { Picture, TILE } from "../photos/PhotoTile";
import type { StageProps } from "../types";
import AiWindow from "./AiWindow";
import {
  type Choice,
  changedHere,
  emptyView,
  isAiAvailable,
  isPending,
  KIND_LABELS,
  versionRequest,
  type WindowData,
  windowData,
} from "./aiPhotos";
import type { AiPhotosStage } from "./useAiPhotos";

type Props = StageProps<"photos"> & {
  color: DraftColor;
  shared: AiPhotosStage;
};

const KINDS = ["thumb", "use"] as const;

/**
 * F5 of one color, in the list of its photos: the proposals as tiles, "Dodaj z AI" and the window. Nothing in a read
 * only card, in a locked color and in the correction after a publication.
 */
export default function PhotoAi(props: Props) {
  const { ai, color } = props;
  if (!ai || !isAiAvailable(props, color.id)) return null;
  return <ColorAi {...props} ai={ai} />;
}

type ColorProps = Props & { ai: AiState };

/** The proposals of one kind of the color, and the fields of its window. */
function useKindProposal(
  { ai, draft, color, photos, context, lists, shared, flush }: ColorProps,
  kind: PhotoKind,
  choice: Choice,
) {
  const subjectKey = photoSubjectKey(draft.id, color.id, kind);
  // Read by `generate`, which the hook gets before it can say which version is shown.
  const latest = useRef<{
    data: WindowData | null;
    versions: AiVersionView[];
  }>({ data: null, versions: [] });
  const proposal = useAiProposal({
    subjectKey,
    media: "image",
    initial: {
      // A color that joined after the page was read has no key.
      proposal: ai.proposals[subjectKey] ?? emptyView(subjectKey),
      limits: ai.limits,
    },
    async generate(fix) {
      const { data, versions } = latest.current;
      const refusal = (message: string) => ({
        ok: false as const,
        error: { code: "INVALID" as const, message },
      });
      // A correction takes the data of its version, so what is in the window does not have to be complete.
      const corrected = fix
        ? versionRequest(versions.find(({ n }) => n === fix.basedOn))
        : null;
      if (!data) return refusal("Otwórz okno zdjęcia i spróbuj ponownie.");
      if (!corrected && data.missing) return refusal(data.missing);
      changedHere.add(subjectKey);
      if (!(await flush()))
        return refusal(
          "Ostatnia zmiana nie jest zapisana, więc nie można przygotować zdjęcia. Zapisz ją i spróbuj ponownie.",
        );
      return generatePhotoAction({
        draftId: draft.id,
        colorId: color.id,
        kind,
        request: corrected ?? data.request,
        fix,
      });
    },
  });
  const isReading = useFirstRead(proposal, () => changedHere.has(subjectKey));

  const category = lists.categories.find(({ id }) => id === draft.categoryId);
  const usable = color.photoIds.filter((id) => {
    const photo = photos[id];
    return photo?.state === "ready" && !photo.ai;
  });
  const base =
    kind === "use" ? sameShotBase(draft.colors, photos, color.id) : null;
  const data = windowData({
    kind,
    choice,
    shown: versionRequest(proposal.selected),
    shoe: shared.shoe,
    defaultShoe: defaultShoeText({
      category: category ? getCategoryDisplayName(category) : null,
      sizes: sizesOf(context.sizingTable),
    }),
    usable,
    base,
  });
  latest.current = { data, versions: proposal.versions };

  return {
    kind,
    subjectKey,
    proposal,
    isReading,
    data,
    usable,
    base,
    // A version moved to another color is decided too.
    isPending: isPending(
      subjectKey,
      proposal,
      draft.colors.flatMap(({ photoIds }) => photoIds),
    ),
  };
}

export type KindProposal = ReturnType<typeof useKindProposal>;

function ColorAi(props: ColorProps) {
  const { color, shared } = props;
  const [choice, setChoice] = useState<Choice>({});
  const kinds = {
    thumb: useKindProposal(props, "thumb", choice),
    use: useKindProposal(props, "use", choice),
  };
  const name = variantName(color) || "kolor bez nazwy";

  const { reportPending } = shared;
  const waiting = KINDS.filter((kind) => kinds[kind].isPending).length;
  useEffect(() => {
    reportPending(color.id, waiting);
    return () => reportPending(color.id, 0);
  }, [color.id, waiting, reportPending]);

  const { target } = shared;
  const open = target?.colorId === color.id ? target : undefined;
  const hasNoPhotos = kinds.thumb.usable.length === 0;
  const isProcessing = color.photoIds.some((id) =>
    ["uploading", "processing"].includes(props.photos[id]?.state ?? ""),
  );

  return (
    <>
      {KINDS.map((kind) => (
        <ProposalTile
          key={kind}
          item={kinds[kind]}
          colorId={color.id}
          colorName={name}
          onOpen={() => shared.open({ colorId: color.id, kind })}
        />
      ))}
      <li
        className={`${TILE} flex flex-col items-center justify-center gap-1 border-2 border-dashed bg-transparent p-1`}
      >
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Sparkles aria-hidden className="size-3" /> Dodaj z AI
        </span>
        {KINDS.map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant="outline"
            className="h-7 w-full px-1 text-xs"
            data-ai-add={`${color.id} ${kind}`}
            aria-label={`Dodaj z AI: ${KIND_LABELS[kind]}, ${name}`}
            disabled={hasNoPhotos}
            onClick={() => shared.open({ colorId: color.id, kind })}
          >
            {KIND_LABELS[kind]}
          </Button>
        ))}
      </li>
      {hasNoPhotos && (
        <li className="order-last basis-full text-sm text-muted-foreground">
          {isProcessing
            ? "Poczekaj, aż tło zniknie z co najmniej jednego zdjęcia."
            : "Dodaj zdjęcie buta, z którego AI zrobi nowe."}
        </li>
      )}
      {open && (
        <AiWindow
          {...props}
          key={open.kind}
          item={kinds[open.kind]}
          target={open}
          colorName={name}
          onChoice={(next) => setChoice((current) => ({ ...current, ...next }))}
        />
      )}
    </>
  );
}

/** "Tworzę", "Nie udało się" or "Do akceptacji". Nothing when the proposal is accepted or there is none. */
function ProposalTile({
  item: { kind, proposal, isPending },
  colorId,
  colorName,
  onOpen,
}: {
  item: KindProposal;
  colorId: string;
  colorName: string;
  onOpen: () => void;
}) {
  const { state, selected } = proposal;
  const isMaking = state === "GENERATING" || state === "FIXING";
  if (!isMaking && state !== "ERROR" && !isPending) return null;
  const label = KIND_LABELS[kind].toLowerCase();
  const text = isMaking
    ? `Tworzę: ${label}`
    : state === "ERROR"
      ? "Nie udało się"
      : "Do akceptacji";
  return (
    <li className={TILE}>
      <button
        type="button"
        className="block size-full cursor-pointer"
        data-ai-tile={`${colorId} ${kind}`}
        aria-label={`${isMaking ? text : `${text}: ${label}`}, ${colorName}`}
        onClick={onOpen}
      >
        {selected && <Picture url={selected.imageUrl} alt="" />}
      </button>
      {isMaking || state === "ERROR" ? (
        <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/85 p-1 text-center text-xs">
          {isMaking ? (
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
          ) : (
            <CircleAlert aria-hidden className="size-4 text-destructive" />
          )}
          {text}
        </span>
      ) : (
        <Badge className="pointer-events-none absolute bottom-1 left-1">
          <Sparkles aria-hidden /> {text}
        </Badge>
      )}
    </li>
  );
}
