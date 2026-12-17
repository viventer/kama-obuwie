"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { limitMessage } from "@/modules/ai/components/barText";
import { activeLimit } from "@/modules/ai/hooks/proposalState";
import { useAiProposal } from "@/modules/ai/hooks/useAiProposal";
import { useFirstRead } from "@/modules/ai/hooks/useFirstRead";
import { suggestScenesAction } from "@/modules/drafts/actions";
import {
  ScenesAnswerSchema,
  scenesSubjectKey,
} from "@/modules/drafts/photoProposal";
import type { AiState } from "@/modules/drafts/types";
import { changedHere, emptyView } from "./aiPhotos";

/** The scene of a photo in use, with suggestions shared by the colors of the draft. They never stop "Generuj". */
export default function SceneField({
  ai,
  draftId,
  colorId,
  flush,
  photoIds,
  shoe,
  scene,
  onScene,
}: {
  ai: AiState;
  draftId: string;
  colorId: string;
  flush: () => Promise<boolean>;
  photoIds: string[];
  shoe: string;
  scene: string;
  onScene: (scene: string) => void;
}) {
  const ids = useId();
  const subjectKey = scenesSubjectKey(draftId);
  const proposal = useAiProposal({
    subjectKey,
    initial: {
      proposal: ai.proposals[subjectKey] ?? emptyView(subjectKey),
      limits: ai.limits,
    },
    async generate() {
      changedHere.add(subjectKey);
      if (!(await flush()))
        return {
          ok: false,
          error: {
            code: "INVALID",
            message:
              "Ostatnia zmiana nie jest zapisana, więc nie można zaproponować scen. Zapisz ją i spróbuj ponownie.",
          },
        };
      return suggestScenesAction({ draftId, colorId, photoIds, shoe });
    },
  });
  const isReading = useFirstRead(proposal, () => changedHere.has(subjectKey));

  const { state, selected, limits } = proposal;
  const isMaking = state === "GENERATING" || state === "FIXING";
  const limit = isMaking ? null : activeLimit(limits);
  const answer = ScenesAnswerSchema.safeParse(selected?.output).data;
  const isOff =
    isReading ||
    proposal.pending ||
    photoIds.length === 0 ||
    shoe.trim() === "";

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={`${ids}-scene`}>Scena</Label>
      <Textarea
        id={`${ids}-scene`}
        value={scene}
        maxLength={500}
        onChange={(event) => onScene(event.target.value)}
      />
      {!isMaking && !limit && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="self-start aria-disabled:opacity-50"
          aria-disabled={isOff || undefined}
          onClick={() => {
            if (isOff) return;
            if (proposal.versions.length > 0) proposal.regenerate();
            else proposal.generate();
          }}
        >
          <Sparkles aria-hidden /> Zaproponuj sceny
        </Button>
      )}
      <div role="status" className="text-sm text-muted-foreground">
        {isMaking ? (
          <p className="flex items-center gap-2">
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            Szukam pomysłów…
          </p>
        ) : limit ? (
          <p>{limitMessage(limit, limits)}</p>
        ) : state === "ERROR" ? (
          <p>Nie udało się zaproponować scen. Opisz scenę samodzielnie.</p>
        ) : null}
      </div>
      {answer && !isMaking && (
        <RadioGroup
          aria-label="Propozycje scen"
          className="gap-2"
          value={String(answer.scenes.indexOf(scene))}
          onValueChange={(index) => onScene(answer.scenes[Number(index)])}
        >
          {answer.scenes.map((suggestion, index) => (
            <Label
              key={suggestion}
              className="flex items-start gap-2 font-normal leading-snug"
            >
              <RadioGroupItem value={String(index)} />
              <span className="min-w-0 wrap-anywhere">
                {suggestion}{" "}
                {index === answer.recommended && (
                  <Badge variant="secondary">Polecana</Badge>
                )}
              </span>
            </Label>
          ))}
        </RadioGroup>
      )}
    </div>
  );
}
