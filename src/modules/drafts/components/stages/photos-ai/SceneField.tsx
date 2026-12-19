"use client";

import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import AiProposalBar from "@/modules/ai/components/AiProposalBar";
import { useAiProposal } from "@/modules/ai/hooks/useAiProposal";
import { useFirstRead } from "@/modules/ai/hooks/useFirstRead";
import { suggestScenesAction } from "@/modules/drafts/actions";
import {
  ScenesAnswerSchema,
  scenesSubjectKey,
} from "@/modules/drafts/photoProposal";
import type { AiState } from "@/modules/drafts/types";
import { changedHere, emptyView } from "./aiPhotos";

/**
 * The scene of a photo in use, with suggestions shared by the colors of the draft, in the usual AI bar (versions,
 * "Co poprawić?"). They never stop "Generuj".
 */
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
    async generate(fix) {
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
      return suggestScenesAction({ draftId, colorId, photoIds, shoe, fix });
    },
  });
  const isReading = useFirstRead(proposal, () => changedHere.has(subjectKey));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={`${ids}-scene`}>Scena</Label>
      <Textarea
        id={`${ids}-scene`}
        value={scene}
        maxLength={500}
        onChange={(event) => onScene(event.target.value)}
      />
      <AiProposalBar
        key={subjectKey}
        proposal={{ ...proposal, pending: proposal.pending || isReading }}
        label="Zaproponuj sceny"
        generateOff={photoIds.length === 0 || shoe.trim() === ""}
      >
        {(version) => {
          const answer = ScenesAnswerSchema.safeParse(version.output).data;
          if (!answer) return null;
          return (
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
          );
        }}
      </AiProposalBar>
    </div>
  );
}
