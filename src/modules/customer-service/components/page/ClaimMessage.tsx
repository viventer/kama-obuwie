"use client";

import { Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Textarea } from "@/components/ui/textarea";
import AiProposalBar from "@/modules/ai/components/AiProposalBar";
import { activeLimit } from "@/modules/ai/hooks/proposalState";
import { useFirstRead } from "@/modules/ai/hooks/useFirstRead";
import {
  type ClaimChoices,
  ClaimOutputSchema,
  MESSAGE_MAX,
} from "@/modules/customer-service/schemas";
import type { AiLimits, AiProposalView } from "@/server/ai/types";
import { usePageEnvironment } from "./environment";
import { Notice } from "./Notice";
import { ACCENT } from "./styles";

/** The text of the field and the version it came from, so "edited" is measured against that version. */
export type ClaimText = {
  text: string;
  baseline: { key: string; n: number; text: string } | null;
};

export const isEdited = ({ text, baseline }: ClaimText): boolean =>
  text.trim() !== "" && text.trim() !== baseline?.text.trim();

const emptyView = (subjectKey: string): AiProposalView => ({
  subjectKey,
  state: "NONE",
  versions: [],
  current: null,
  accepted: null,
  instruction: null,
});

/**
 * The message of "Uznaj reklamację" for one set of choices. Other choices are another proposal, so this component is
 * drawn once per key: the dialog keeps the text. Nothing is written before the choices are made (K20), and a text
 * changed by hand is never replaced without a click.
 */
export default function ClaimMessage({
  threadId,
  subjectKey,
  choices,
  initialProposal,
  limits,
  value,
  onChange,
  isLocked,
  template,
  error,
  hints,
}: {
  threadId: string;
  subjectKey: string;
  choices: ClaimChoices;
  initialProposal: AiProposalView | null;
  limits: AiLimits;
  value: ClaimText;
  onChange: (value: ClaimText) => void;
  isLocked: boolean;
  template: "C" | "D";
  error: string | null;
  hints: React.ReactNode;
}) {
  const { actions, useProposal, isPreview } = usePageEnvironment();
  const valueRef = useRef(value);
  valueRef.current = value;

  const control = useProposal({
    subjectKey,
    initial: { proposal: initialProposal ?? emptyView(subjectKey), limits },
    generate(fix) {
      const current = valueRef.current;
      const isHandWritten =
        isEdited(current) && current.baseline?.key === subjectKey;
      return actions.requestClaimMessage({
        threadId,
        choices,
        fix,
        currentText: isHandWritten ? current.text : null,
      });
    },
  });

  const isReading = useFirstRead(control, () => initialProposal === null);
  useEffect(() => {
    if (!isPreview) control.refresh();
    // Once, when the key is opened.
  }, []);

  // A version that is shown fills the field, unless the person changed the text: then it waits for a click.
  const selected = control.selected;
  const parsed = ClaimOutputSchema.safeParse(selected?.output);
  const proposalText = parsed.success ? parsed.data.text : null;
  const [pending, setPending] = useState<{ n: number; text: string } | null>(
    null,
  );
  const newest = control.versions.at(-1)?.n ?? null;
  const lastNewest = useRef(newest);
  useEffect(() => {
    const arrived = newest !== lastNewest.current;
    lastNewest.current = newest;
    if (!selected || proposalText === null) return;
    const current = valueRef.current;
    if (
      current.baseline?.key === subjectKey &&
      current.baseline.n === selected.n
    )
      return;
    const isCorrection =
      arrived && selected.n === newest && selected.instruction !== null;
    if (!isEdited(current) || isCorrection) {
      setPending(null);
      onChange({
        text: proposalText,
        baseline: { key: subjectKey, n: selected.n, text: proposalText },
      });
    } else setPending({ n: selected.n, text: proposalText });
  }, [selected?.n, proposalText, subjectKey, newest]);

  // The first generation starts by itself once the choices are made and nothing was prepared for them.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current || isReading || control.pending) return;
    if (control.state !== "NONE" || isEdited(valueRef.current)) return;
    if (activeLimit(control.limits, "text")) return;
    autoStarted.current = true;
    control.generate();
  }, [isReading, control.state, control.pending]);

  const isBusy = control.state === "GENERATING" || control.state === "FIXING";
  const isStale = isEdited(value) && value.baseline?.key !== subjectKey;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="claim-text" className="text-sm font-medium">
          Wiadomość do kupującego{" "}
          <span className="font-normal text-muted-foreground">
            · szablon {template}
          </span>
        </label>
        {isStale && !isBusy && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              autoStarted.current = true;
              control.generate();
            }}
          >
            Przygotuj dla nowych wyborów
          </Button>
        )}
      </div>
      {isStale && !isBusy && (
        <p className="text-xs text-muted-foreground">
          Zmieniłeś wybory po edycji tekstu. Tekst zostaje, dopóki nie
          przygotujesz nowego.
        </p>
      )}
      {pending && (
        <Notice
          tone="info"
          icon={<Sparkles aria-hidden className={ACCENT} />}
          actions={
            <Button
              type="button"
              onClick={() => {
                onChange({
                  text: pending.text,
                  baseline: {
                    key: subjectKey,
                    n: pending.n,
                    text: pending.text,
                  },
                });
                setPending(null);
              }}
            >
              Wstaw propozycję
            </Button>
          }
        >
          <p>Propozycja AI jest gotowa. Wstawienie zastąpi Twój tekst.</p>
        </Notice>
      )}
      <AiProposalBar
        proposal={control}
        label="Przygotuj wiadomość"
        generateOff={isReading}
      />
      <Textarea
        id="claim-text"
        data-focus="claim-text"
        value={value.text}
        maxLength={MESSAGE_MAX}
        readOnly={isLocked || (isBusy && control.versions.length > 0)}
        aria-invalid={error !== null}
        aria-describedby={error ? "claim-text-error" : undefined}
        className="min-h-56"
        onChange={(event) =>
          onChange({ text: event.target.value, baseline: value.baseline })
        }
      />
      {error && (
        <p
          id="claim-text-error"
          role="alert"
          className="text-[0.8125rem] text-destructive"
        >
          {error}
        </p>
      )}
      {hints}
    </div>
  );
}
