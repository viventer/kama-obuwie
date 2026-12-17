"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import type { StageProblem } from "@/modules/drafts/stages";
import { focusField } from "../card/focusField";

/** Under the stage of a correction: it is saved as a whole, not while typing. */
export default function FixFooter({
  isReadOnly,
  problems,
  uploading,
  onSave,
  onDiscard,
}: {
  isReadOnly: boolean;
  problems: StageProblem[];
  /** Photos on their way. The correction waits for them. */
  uploading: number;
  onSave: () => Promise<void>;
  onDiscard: () => Promise<void>;
}) {
  const [running, setRunning] = useState<"save" | "discard">();
  const isBusy = running !== undefined || uploading > 0;
  const start = async (kind: "save" | "discard") => {
    if (isBusy) return;
    setRunning(kind);
    const work = kind === "save" ? onSave() : onDiscard();
    await work.finally(() => setRunning(undefined));
  };
  return (
    <div className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-4 rounded-xs border border-primary bg-card px-4 py-3 text-sm text-card-foreground shadow-md">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
        {uploading > 0 && (
          <span role="status">Wgrywam zdjęcia: {uploading}.</span>
        )}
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
        <Button
          variant="outline"
          className="aria-disabled:opacity-50"
          aria-disabled={isBusy}
          onClick={() => start("discard")}
        >
          {running === "discard" ? "Odrzucam…" : "Odrzuć zmianę"}
        </Button>
        <Button
          variant="important"
          className="aria-disabled:opacity-50"
          aria-disabled={isBusy}
          disabled={isReadOnly || problems.some(({ temporary }) => !temporary)}
          onClick={() => start("save")}
        >
          <Check aria-hidden />{" "}
          {running === "save" ? "Zapisuję…" : "Zapisz poprawkę"}
        </Button>
      </div>
    </div>
  );
}
