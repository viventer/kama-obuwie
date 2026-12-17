import { LoaderCircle, Play } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SetPercentageSchema } from "@/modules/quantity-discounts/schemas";

/** `aria-disabled` keeps the focus on a button that has just been used, `disabled` would drop it. */
export const ARIA_DISABLED =
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

export const RUN_BUTTON_ID = "quantity-discounts-run";

/** The settings of the automation and "Uruchom teraz". */
export default function SettingsBar({
  enabled,
  percentage,
  locked,
  savingPercentage,
  lastRun,
  canRun,
  recalculating,
  nothingToChange,
  onToggleAutomation,
  onSavePercentage,
  onRun,
}: {
  enabled: boolean;
  percentage: number;
  /** A run works: nothing can be changed. */
  locked: boolean;
  savingPercentage: boolean;
  lastRun: string;
  canRun: boolean;
  /** The numbers of the table are being read again. */
  recalculating: boolean;
  nothingToChange: boolean;
  onToggleAutomation: (enabled: boolean) => void;
  onSavePercentage: (percentage: number) => void;
  onRun: () => void;
}) {
  /** Null until the field is edited: it then shows the saved value. */
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const value = draft ?? String(percentage);
  const dirty = value !== String(percentage);
  const canSave = dirty && !locked && !savingPercentage;

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    const parsed = SetPercentageSchema.safeParse({
      percentage: /^\d+$/.test(value) ? Number(value) : 0,
    });
    setInvalid(!parsed.success);
    if (!parsed.success) {
      field.current?.focus();
      return;
    }
    setDraft(String(parsed.data.percentage));
    onSavePercentage(parsed.data.percentage);
  };

  return (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-5 rounded-xs border bg-card px-5 py-4 text-sm">
      <div className="flex flex-col gap-2">
        <span id="automation-label" className="font-medium leading-none">
          Automat
        </span>
        <div className="flex min-h-8 items-center gap-2">
          <Switch
            checked={enabled}
            disabled={locked}
            onCheckedChange={onToggleAutomation}
            aria-labelledby="automation-label automation-text"
          />
          <span id="automation-text">Co noc o 3:00</span>
        </div>
        {!enabled && (
          <p className="max-w-sm text-muted-foreground">
            Wyłączony. Obecne rabaty zostają bez zmian.
          </p>
        )}
      </div>

      <form className="flex flex-col gap-2" onSubmit={save} noValidate>
        <Label htmlFor="percentage">Rabat na 2. przedmiot</Label>
        <div className="flex min-h-8 items-center gap-2">
          <Input
            ref={field}
            id="percentage"
            inputMode="numeric"
            maxLength={3}
            value={value}
            disabled={locked}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "percentage-error" : undefined}
            onChange={(event) => {
              setDraft(event.target.value.trim());
              setInvalid(false);
            }}
            className="w-20 bg-background text-right"
          />
          <span>%</span>
          <Button
            type="submit"
            aria-disabled={!canSave}
            className={ARIA_DISABLED}
          >
            Zapisz
          </Button>
        </div>
        {invalid && (
          <p id="percentage-error" role="alert" className="text-destructive">
            Wpisz liczbę całkowitą od 15 do 30.
          </p>
        )}
      </form>

      <div className="ml-auto flex flex-col items-end gap-2 text-right">
        <Button
          id={RUN_BUTTON_ID}
          type="button"
          variant="important"
          aria-disabled={!canRun}
          aria-describedby="run-hint"
          className={ARIA_DISABLED}
          onClick={() => {
            if (canRun) onRun();
          }}
        >
          <Play aria-hidden />
          Uruchom teraz
        </Button>
        <div id="run-hint" className="max-w-lg text-muted-foreground">
          <p>{lastRun}</p>
          {recalculating ? (
            <p className="flex items-center justify-end gap-1.5">
              <LoaderCircle
                aria-hidden
                className="size-3.5 animate-spin motion-reduce:animate-none"
              />
              Przeliczam zmiany…
            </p>
          ) : (
            nothingToChange && <p>Nie ma nic do zmiany.</p>
          )}
        </div>
      </div>
    </div>
  );
}
