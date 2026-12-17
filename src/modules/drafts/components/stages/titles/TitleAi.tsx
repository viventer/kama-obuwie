"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import AiProposalBar from "@/modules/ai/components/AiProposalBar";
import { useAiProposal } from "@/modules/ai/hooks/useAiProposal";
import { useFirstRead } from "@/modules/ai/hooks/useFirstRead";
import {
  acceptTitleAction,
  generateTitlesAction,
} from "@/modules/drafts/actions";
import type { DraftColor } from "@/modules/drafts/schemas";
import { isInheritedStage, sizesOf, titleLimit } from "@/modules/drafts/stages";
import {
  TitlesVersionSchema,
  titleSubjectKey,
} from "@/modules/drafts/titlesProposal";
import type { AiState } from "@/modules/drafts/types";
import type { StageProps } from "../types";

/** Colors with titles generated or accepted in this tab: the state from the page read is older than they are. */
const changedHere = new Set<string>();

type Props = StageProps<"titles"> & { color: DraftColor };

/** AI titles of one color (F3). Without AI in a read only card and in the correction after a publication. */
export default function TitleAi(props: Props) {
  const { ai, draft, color, disabled, only } = props;
  if (!ai || disabled || only !== null) return null;
  const subjectKey = titleSubjectKey(draft.id, color.id);
  return (
    <TitleProposals
      {...props}
      key={subjectKey}
      subjectKey={subjectKey}
      ai={ai}
    />
  );
}

function TitleProposals({
  subjectKey,
  ai,
  draft,
  color,
  context,
  save,
  flush,
}: Props & { subjectKey: string; ai: AiState }) {
  const run = useRunAction();
  const { showToast } = useToast();
  const [isChoosing, setIsChoosing] = useState(false);
  // A second click comes before the render that shows the first one.
  const choosing = useRef(false);
  const proposal = useAiProposal({
    subjectKey,
    initial: {
      // A color that joined after the page was read has no key.
      proposal: ai.proposals[subjectKey] ?? {
        subjectKey,
        state: "NONE",
        versions: [],
        current: null,
        accepted: null,
        instruction: null,
      },
      limits: ai.limits,
    },
    // The server builds the input from the saved draft.
    async generate(fix) {
      changedHere.add(subjectKey);
      if (!(await flush()))
        return {
          ok: false,
          error: {
            code: "INVALID",
            message:
              "Ostatnia zmiana nie jest zapisana, więc nie można przygotować propozycji. Zapisz ją i spróbuj ponownie.",
          },
        };
      return generateTitlesAction({
        draftId: draft.id,
        colorId: color.id,
        fix,
      });
    },
  });
  const isReading = useFirstRead(proposal, () => changedHere.has(subjectKey));
  const newestTitle = useRef(color.title);
  newestTitle.current = color.title;
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);
  const limit = titleLimit(sizesOf(context.sizingTable));

  /** Sets the title of this color, with `only` when the field still holds that one. */
  const setTitle = (title: string, only?: string) =>
    save((current) => ({
      ...current,
      colors: current.colors.map((other) =>
        other.id === color.id && (only === undefined || other.title === only)
          ? { ...other, title }
          : other,
      ),
    }));

  async function choose(n: number, title: string) {
    if (choosing.current) return;
    choosing.current = true;
    setIsChoosing(true);
    const previous = color.title;
    if (title !== previous) {
      void setTitle(title);
      showToast("Tytuł zmieniony.", "default", undefined, {
        label: "Cofnij",
        onClick: async () => {
          if (newestTitle.current !== title)
            return showToast("Tytuł zmienił się później, więc zostaje.");
          // The toast outlives the card, but the card is what saves.
          if (!(await setTitle(previous, title)) && !isShown.current)
            showToast("Otwórz model, żeby cofnąć zmianę tytułu.", "error");
        },
      });
    }
    // Accepted only once saved, because the server compares the saved title with the version.
    if (await flush()) {
      const accepted = await run(
        acceptTitleAction({ draftId: draft.id, colorId: color.id, n }),
      );
      changedHere.add(subjectKey);
      if (accepted) proposal.refresh();
    }
    choosing.current = false;
    setIsChoosing(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <AiProposalBar
        proposal={isReading ? { ...proposal, pending: true } : proposal}
        label="Zaproponuj tytuły"
      >
        {(version) => {
          const parsed = TitlesVersionSchema.safeParse(version.output);
          if (!parsed.success) return null;
          return (
            <ul className="flex flex-col gap-2">
              {parsed.data.titles.map((title) => {
                const isChosen = title === color.title.trim();
                return (
                  <li key={title}>
                    <Button
                      type="button"
                      variant="outline"
                      aria-pressed={isChosen}
                      // Not `disabled` while it saves: the button would lose the focus.
                      aria-disabled={isChoosing || undefined}
                      className="h-auto w-full justify-between gap-3 whitespace-normal py-2 text-left font-normal hover:border-primary hover:bg-card aria-pressed:border-primary"
                      onClick={() => void choose(version.n, title)}
                    >
                      <span className="min-w-0 wrap-anywhere">{title}</span>
                      <span
                        className={cn(
                          "text-sm",
                          !isChosen && title.length > limit
                            ? "text-destructive"
                            : "text-muted-foreground",
                        )}
                      >
                        {isChosen ? "wybrany" : `${title.length}/${limit}`}
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          );
        }}
      </AiProposalBar>
      {!isInheritedStage(draft, "parameters") &&
        !draft.doneStages.includes("parameters") && (
          <p className="text-sm text-muted-foreground">
            Parametry nie są jeszcze gotowe, propozycje mogą być mniej trafne.
          </p>
        )}
    </div>
  );
}
