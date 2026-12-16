"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { CardStage, DraftStage } from "@/modules/drafts/schemas";
import { STAGE_LABELS, type StageProblem } from "@/modules/drafts/stages";
import { focusField } from "./focusField";

const SHOWN_PROBLEMS = 4;

/** "Gotowe" with what is still missing (K7). Each missing thing leads to its field. */
export default function StageFooter({
  stage,
  next,
  isDone,
  isReadOnly,
  problems,
  hint,
  onSetDone,
  onOpenStage,
}: {
  stage: DraftStage;
  next: CardStage;
  isDone: boolean;
  isReadOnly: boolean;
  problems: StageProblem[];
  /** From the stage, see `StageProps.setHint`. */
  hint: string | null;
  onSetDone: (done: boolean) => Promise<void>;
  onOpenStage: (stage: CardStage) => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const setDone = async (done: boolean) => {
    if (isSaving) return;
    setIsSaving(true);
    await onSetDone(done).finally(() => setIsSaving(false));
  };
  const goNext = (
    <Button onClick={() => onOpenStage(next)}>
      Dalej: {STAGE_LABELS[next]}
    </Button>
  );

  return (
    <div className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-4 rounded-xs border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-md">
      {isReadOnly ? (
        <>
          <span />
          {goNext}
        </>
      ) : isDone ? (
        <>
          <span className="flex items-center gap-2">
            <Check aria-hidden className="size-4" /> Etap gotowy
            <Button
              variant="link"
              size="sm"
              aria-disabled={isSaving}
              onClick={() => setDone(false)}
            >
              Cofnij
            </Button>
          </span>
          {goNext}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {problems.length === 0 ? (
              <span className="text-muted-foreground">
                {hint ?? "Wszystko uzupełnione."}
              </span>
            ) : (
              <span className="text-muted-foreground">Brakuje:</span>
            )}
            {problems.slice(0, SHOWN_PROBLEMS).map(({ field, message }) => (
              <button
                key={`${field} ${message}`}
                type="button"
                className="cursor-pointer underline underline-offset-4 hover:no-underline"
                onClick={() => focusField(field)}
              >
                {message}
              </button>
            ))}
            {problems.length > SHOWN_PROBLEMS && (
              <span className="text-muted-foreground">
                i {problems.length - SHOWN_PROBLEMS} więcej
              </span>
            )}
          </div>
          <div className="ml-auto flex items-center gap-4">
            <span className="whitespace-nowrap text-muted-foreground">
              Dalej: {STAGE_LABELS[next]}
            </span>
            <Button
              variant="important"
              aria-label={`Gotowe: ${STAGE_LABELS[stage]}`}
              aria-disabled={isSaving}
              disabled={problems.length > 0}
              onClick={() => setDone(true)}
            >
              <Check aria-hidden /> Gotowe
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
