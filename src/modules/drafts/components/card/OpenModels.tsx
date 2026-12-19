"use client";

import { ChevronLeft, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/admin/ui/popover";
import { draftName } from "@/modules/drafts/modelKey";
import { CARD_STAGES, type CardStage } from "@/modules/drafts/schemas";
import {
  STAGE_LABELS,
  type StageProblem,
  stageStatus,
} from "@/modules/drafts/stages";
import type { DraftListItem } from "@/modules/drafts/types";
import { closeModels, openModel, useOpenModels } from "./openModels";
import StageMark from "./StageMark";
import {
  type Mark,
  modelNote,
  openStages,
  plural,
  publicationProgress,
  publishStatus,
  STAGE_STATUS_LABELS,
} from "./summaries";

const LIST = "/admin-panel/drafts";
const draftHref = (id: string, stage?: CardStage) =>
  `${LIST}/${id}${stage ? `?stage=${stage}` : ""}`;

type Model = Pick<DraftListItem, "draft" | "publication"> & {
  thumbUrl: string | null;
};

/**
 * The column of open models: the model in work with its stages, the others with their marks. `models` are all drafts of
 * the list; without them only the model in work is shown.
 */
export default function OpenModels({
  models,
  current,
  stage,
  problemsOf,
  onOpenStage,
}: {
  models: DraftListItem[] | undefined;
  /** With the changes of this window. */
  current: Model;
  stage: CardStage;
  problemsOf: (stage: CardStage) => StageProblem[];
  onOpenStage: (stage: CardStage) => void;
}) {
  const router = useRouter();
  const openIds = useOpenModels();
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const currentId = current.draft.id;

  useEffect(() => {
    openModel(currentId);
  }, [currentId]);
  // Forgets the models that were published or deleted since the last visit.
  useEffect(() => {
    if (!models) return;
    const known = new Set([currentId, ...models.map(({ draft }) => draft.id)]);
    closeModels(...openIds.filter((id) => !known.has(id)));
  }, [models, currentId, openIds]);

  const others = new Map<string, Model>(
    (models ?? []).map((item) => [
      item.draft.id,
      { ...item, thumbUrl: item.thumbUrls[0] ?? null },
    ]),
  );
  // The model in work is in the column even before the storage says so, or when it cannot be written.
  const ids = openIds.includes(currentId) ? openIds : [...openIds, currentId];
  const open = ids.flatMap((id) => {
    const model = id === currentId ? current : others.get(id);
    return model ? [model] : [];
  });
  const rest = [...others.values()].filter(
    ({ draft }) => !ids.includes(draft.id),
  );

  const close = (id: string) => {
    closeModels(id);
    if (id !== currentId) return;
    const next = open.find(({ draft }) => draft.id !== currentId);
    router.push(next ? draftHref(next.draft.id) : LIST);
  };

  return (
    <nav
      aria-label="Otwarte modele"
      className="flex flex-col gap-2 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto"
    >
      <Button asChild variant="ghost" className="self-start">
        <Link href={LIST}>
          <ChevronLeft aria-hidden /> Wszystkie wersje robocze
        </Link>
      </Button>
      {open.map((model) => {
        const { id } = model.draft;
        const isCurrent = id === currentId;
        return (
          <div
            key={id}
            className={`rounded-xs border bg-card ${isCurrent ? "border-brand" : ""}`}
          >
            <ModelHead
              model={model}
              isCurrent={isCurrent}
              onClose={() => close(id)}
            />
            {isCurrent ? (
              <CurrentStages
                model={model}
                stage={stage}
                problemsOf={problemsOf}
                onOpenStage={onOpenStage}
              />
            ) : (
              <StageDots model={model} />
            )}
          </div>
        );
      })}
      {rest.length > 0 && (
        <Popover open={isPickerOpen} onOpenChange={setIsPickerOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="self-start">
              <Plus aria-hidden /> Otwórz kolejny model
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="flex max-h-80 flex-col gap-1 overflow-y-auto p-2"
          >
            {rest.map(({ draft, thumbUrl }) => (
              <Link
                key={draft.id}
                href={draftHref(draft.id)}
                className="flex items-center gap-2 rounded-xs p-1 text-sm hover:bg-foreground/15"
              >
                <Thumb url={thumbUrl} />
                {draftName(draft)}
              </Link>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </nav>
  );
}

export function Thumb({ url }: { url: string | null }) {
  return url ? (
    // biome-ignore lint/performance/noImgElement: a signed address that changes every hour
    <img src={url} alt="" className="size-9 shrink-0 rounded-xs object-cover" />
  ) : (
    <span aria-hidden className="size-9 shrink-0 rounded-xs bg-foreground/10" />
  );
}

function ModelHead({
  model: { draft, publication, thumbUrl },
  isCurrent,
  onClose,
}: {
  model: Model;
  isCurrent: boolean;
  onClose: () => void;
}) {
  const progress = publication ? publicationProgress(publication) : null;
  const label = (
    <>
      <Thumb url={thumbUrl} />
      <span className="min-w-0">
        <b className="block truncate">{draftName(draft)}</b>
        <span className="block truncate text-xs text-muted-foreground">
          {modelNote(draft, publication)}
        </span>
      </span>
    </>
  );
  return (
    <>
      <div className="flex items-center gap-2 py-2 pr-1 pl-2.5">
        {isCurrent ? (
          <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            {label}
          </div>
        ) : (
          <Link
            // After "Wystaw" the card goes on to the next model, so a publication is seen here (spec §2, point 12).
            href={draftHref(draft.id, publication ? "publish" : undefined)}
            className="flex min-w-0 flex-1 items-center gap-2 text-sm hover:underline"
          >
            {label}
          </Link>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-8"
          aria-label={`Zamknij kartę ${draftName(draft)}`}
          title="Zamknij kartę"
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </div>
      {progress && progress.total > 0 && (
        <div
          role="progressbar"
          aria-label="Postęp publikacji"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.finished}
          className="mx-2.5 mb-2 h-1.5 overflow-hidden rounded-full bg-foreground/15"
        >
          <div
            className="h-full bg-success"
            style={{ width: `${(100 * progress.finished) / progress.total}%` }}
          />
        </div>
      )}
    </>
  );
}

function markOf(
  { draft, publication }: Model,
  stage: CardStage,
): { mark: Mark; text: string } {
  if (stage === "publish") return publishStatus(draft, publication);
  const status = stageStatus(draft, stage);
  return { mark: status, text: STAGE_STATUS_LABELS[status] };
}

function CurrentStages({
  model,
  stage,
  problemsOf,
  onOpenStage,
}: {
  model: Model;
  stage: CardStage;
  problemsOf: (stage: CardStage) => StageProblem[];
  onOpenStage: (stage: CardStage) => void;
}) {
  const note = (other: CardStage): string => {
    const { mark, text } = markOf(model, other);
    if (other === "publish") {
      const left = openStages(model.draft).length;
      return !model.publication && left
        ? `najpierw ${plural(left, ["etap", "etapy", "etapów"])}`
        : text;
    }
    if (mark === "started" || (other === stage && mark === "todo")) {
      const lacking = problemsOf(other).length;
      return lacking ? `brakuje: ${lacking}` : "do zatwierdzenia";
    }
    return mark === "todo" || mark === "done" ? "" : text;
  };
  return (
    <ul aria-label="Etapy" className="flex flex-col px-1.5 pb-1.5">
      {CARD_STAGES.map((other) => {
        const { mark, text } = markOf(model, other);
        const shown = note(other);
        return (
          <li key={other}>
            <button
              type="button"
              aria-current={other === stage ? "step" : undefined}
              className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xs px-1.5 py-1.5 text-left text-sm leading-tight hover:bg-foreground/10 aria-[current=step]:bg-primary aria-[current=step]:text-primary-foreground"
              onClick={() => onOpenStage(other)}
            >
              <StageMark
                mark={mark}
                // On the colour of the current stage a grey mark would not be seen.
                className={
                  mark === "done" || mark === "ready"
                    ? undefined
                    : "group-aria-[current=step]:border-primary-foreground group-aria-[current=step]:text-primary-foreground"
                }
              />
              <span>
                {STAGE_LABELS[other]}
                {shown && (
                  <span className="block text-xs opacity-75">{shown}</span>
                )}
                {!shown.includes(text) && (
                  <span className="sr-only">, {text}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function StageDots({ model }: { model: Model }) {
  return (
    <div className="flex justify-between px-1.5 pb-1">
      {CARD_STAGES.map((stage) => {
        const { mark, text } = markOf(model, stage);
        const label = `${STAGE_LABELS[stage]}: ${text}`;
        return (
          <Link
            key={stage}
            href={draftHref(model.draft.id, stage)}
            aria-label={`${draftName(model.draft)}, ${label}`}
            title={label}
            className="inline-flex size-8 items-center justify-center rounded-xs hover:bg-foreground/15"
          >
            <StageMark mark={mark} />
          </Link>
        );
      })}
    </div>
  );
}
