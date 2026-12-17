"use client";

import { Sparkles, TriangleAlert } from "lucide-react";
import { type ComponentProps, useEffect, useRef } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/admin/ui/select";
import { cn } from "@/lib/utils";
import AiProposalBar from "@/modules/ai/components/AiProposalBar";
import {
  DESCRIPTION_COMMANDS,
  type DescriptionCommand,
  type DescriptionWarning,
  MAX_REQUEST_LENGTH,
  needsRequest,
} from "@/modules/drafts/descriptionProposal";
import SectionText from "./SectionText";
import type { SectionProposal } from "./useSectionProposal";

const LABELS: Record<DescriptionCommand, string> = {
  sales: "Opis sprzedażowy",
  specification: "Specyfikacja",
  advantages: "Zalety produktu",
  own: "Własne polecenie",
  rewrite: "Popraw obecny tekst",
};

/** "Akceptuj" and "Zastąp tekst". Not `disabled` while it saves: the button would lose the focus. */
export function AcceptButton({
  off,
  onClick,
  className,
  ...props
}: ComponentProps<typeof Button> & { off: boolean }) {
  return (
    <Button
      type="button"
      aria-disabled={off || undefined}
      className={cn(off && "pointer-events-none opacity-50", className)}
      onClick={off ? undefined : onClick}
      {...props}
    />
  );
}

/** Below the photo and the text of a section: what AI proposes, the instruction and the bar of F0. */
export default function SectionAi({
  section,
  label,
}: {
  section: SectionProposal;
  /** "Sekcja 1". */
  label: string;
}) {
  const { shown, command, request, rewritable } = section;
  const commands = DESCRIPTION_COMMANDS.filter(
    (value) => value !== "rewrite" || rewritable,
  );

  return (
    <div ref={section.root} className="flex flex-col gap-3">
      {shown?.place === "field" && (
        <Warnings id={section.warningsId} warnings={shown.warnings} />
      )}
      {shown?.place === "below" && (
        <ProposalBelow section={section} label={label} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={command}
          onValueChange={(value) => section.choose(value as DescriptionCommand)}
        >
          <SelectTrigger
            aria-label={`Polecenie dla AI: ${label}`}
            className="w-56"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {commands.map((value) => (
              <SelectItem key={value} value={value}>
                {LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {needsRequest(command) && (
          <Input
            ref={section.requestField}
            value={request}
            maxLength={MAX_REQUEST_LENGTH}
            placeholder={
              command === "rewrite"
                ? "Co poprawić?"
                : "Napisz, o czym ma być tekst, np. pianka EVA i dlaczego szybko schnie"
            }
            aria-label={
              command === "rewrite"
                ? `Co poprawić w tekście: ${label}`
                : `Własne polecenie dla AI: ${label}`
            }
            className="min-w-48 flex-1"
            onChange={(event) => section.setRequest(event.target.value)}
          />
        )}
      </div>
      <AiProposalBar proposal={section.controls} label="Generuj tekst" />
    </div>
  );
}

/** A proposal for a section that has a text: the text stays until "Zastąp tekst" or a change of the proposal (K8). */
function ProposalBelow({
  section,
  label,
}: {
  section: SectionProposal;
  label: string;
}) {
  const { shown, isBusy, isEditing, warningsId } = section;
  const block = useRef<HTMLDivElement>(null);

  // A proposal changed by hand is the text of the section already. Its editor goes when the person leaves it, but not
  // in the middle of a click, or what is below would move from under the pointer.
  const end = useRef(section.endEditing);
  end.current = section.endEditing;
  useEffect(() => {
    const element = block.current;
    if (!isEditing || !element) return;
    let isPressed = false;
    const close = () =>
      setTimeout(() => {
        if (!isPressed && !element.contains(document.activeElement))
          end.current();
      });
    const press = () => {
      isPressed = true;
    };
    const release = () => {
      isPressed = false;
      close();
    };
    element.addEventListener("focusout", close);
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointerup", release, true);
    return () => {
      element.removeEventListener("focusout", close);
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointerup", release, true);
    };
  }, [isEditing]);

  if (!shown) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: not a fieldset of a form, only a name for what the editor shows
    <div
      ref={block}
      role="group"
      aria-label={`Propozycja: ${label}`}
      aria-describedby={shown.warnings.length > 0 ? warningsId : undefined}
      // Greyed out and out of reach while a new version is made, so the old one cannot be accepted.
      inert={isBusy}
      aria-busy={isBusy}
      className={cn(
        "flex flex-col gap-2 rounded-xs border p-3",
        isBusy && "opacity-50",
      )}
    >
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <Sparkles aria-hidden className="size-4" />
          Propozycja
        </h3>
        {!isEditing && (
          <AcceptButton
            data-accept={section.sectionId}
            data-field={`accept:${section.sectionId}`}
            aria-label={`Zastąp tekst: ${label}`}
            aria-describedby={
              shown.warnings.length > 0 ? warningsId : undefined
            }
            off={!section.canAccept}
            onClick={() => void section.accept()}
          >
            Zastąp tekst
          </AcceptButton>
        )}
      </div>
      <div className="flex h-64 flex-col">
        <SectionText
          value={shown.html}
          onChange={section.edit}
          disabled={false}
        />
      </div>
      <Warnings id={warningsId} warnings={shown.warnings} />
    </div>
  );
}

function Warnings({
  id,
  warnings,
}: {
  id: string;
  warnings: DescriptionWarning[];
}) {
  if (warnings.length === 0) return null;
  return (
    <ul id={id} className="flex flex-col gap-1 text-sm">
      {warnings.map(({ word, reason }) => (
        <li key={word} className="flex items-start gap-1">
          <TriangleAlert
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-destructive"
          />
          <span>
            Sprawdź: „{word}”. {reason}
          </span>
        </li>
      ))}
    </ul>
  );
}
