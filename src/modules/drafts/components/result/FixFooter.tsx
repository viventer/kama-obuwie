"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { StageProblem } from "@/modules/drafts/stages";
import { focusField } from "../card/focusField";

/** Under the stage of a correction: it is saved as a whole, not while typing. */
export default function FixFooter({
  isReadOnly,
  problems,
  onSave,
  onDiscard,
}: {
  isReadOnly: boolean;
  problems: StageProblem[];
  onSave: () => Promise<void>;
  onDiscard: () => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const save = async () => {
    if (isSaving) return;
    setIsSaving(true);
    await onSave().finally(() => setIsSaving(false));
  };
  return (
    <div className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-4 rounded-xs border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-md">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
        {problems.length === 0
          ? "Po zapisaniu wrócisz do wystawiania, żeby je dokończyć."
          : "Brakuje:"}
        {problems.map(({ field, message }) => (
          <button
            key={`${field} ${message}`}
            type="button"
            className="cursor-pointer text-foreground underline underline-offset-4 hover:no-underline"
            onClick={() => focusField(field)}
          >
            {message}
          </button>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-3">
        <Button variant="outline" aria-disabled={isSaving} onClick={onDiscard}>
          Odrzuć zmianę
        </Button>
        <Button
          variant="important"
          aria-disabled={isSaving}
          disabled={isReadOnly || problems.some(({ temporary }) => !temporary)}
          onClick={save}
        >
          <Check aria-hidden /> {isSaving ? "Zapisuję…" : "Zapisz poprawkę"}
        </Button>
      </div>
    </div>
  );
}
