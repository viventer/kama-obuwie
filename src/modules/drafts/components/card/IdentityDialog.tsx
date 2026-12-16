"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/useToast";
import { SingleSearchBox } from "@/modules/catalog/components/form/SingleSearchSelect";
import type { AllegroShoeColors } from "@/modules/catalog/schemas";
import { variantName } from "@/modules/drafts/colors";
import type { RunOperation } from "@/modules/drafts/hooks/useDraftCard";
import {
  type ExistingModel,
  findIdentityProblems,
  identityScope,
} from "@/modules/drafts/importRules";
import { modelKey } from "@/modules/drafts/modelKey";
import type { ProductDraftWithId } from "@/modules/drafts/schemas";
import type { DraftCardActions } from "@/modules/drafts/types";
import { useCardServices } from "./cardServices";

const LOOKUP_DELAY_MS = 300;

type Name = { brand: string; manufacturerCode: string };
type Color = {
  id: string;
  color: string;
  shade?: string;
  additionalColor?: string;
};

const keyOf = ({ brand, manufacturerCode }: Name) =>
  modelKey(brand, manufacturerCode) ?? "";

const toOptions = (values: string[]) =>
  values.map((value) => ({ value, label: value }));

/** Models with a brand and code, asked once per pair while the dialog is open. Undefined while loading. */
function useExistingModels(names: Name[]) {
  const { findExisting } = useCardServices();
  const [found, setFound] = useState<Record<string, ExistingModel[] | null>>(
    {},
  );
  const missing = names.filter(
    (name, index) =>
      keyOf(name) &&
      found[keyOf(name)] === undefined &&
      names.findIndex((other) => keyOf(other) === keyOf(name)) === index,
  );
  const request = JSON.stringify(missing);

  useEffect(() => {
    const asked = JSON.parse(request) as Name[];
    if (asked.length === 0) return;
    const timer = setTimeout(() => {
      for (const name of asked)
        void findExisting(name)
          .catch(() => null)
          .then((result) =>
            setFound((before) => ({
              ...before,
              [keyOf(name)]: result?.ok ? result.data : null,
            })),
          );
    }, LOOKUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [request, findExisting]);

  return {
    of: (name: Name) => found[keyOf(name)],
    retry: () => setFound({}),
  };
}

/** "Zmień" next to the name of the model (spec §2, step 3; K38). Mounted only while open. */
export default function IdentityDialog({
  draft,
  colors,
  run,
  changeIdentity,
  onClose,
}: {
  draft: ProductDraftWithId;
  /** The Allegro dictionaries. Null when Allegro did not answer. */
  colors: AllegroShoeColors | null;
  run: RunOperation;
  changeIdentity: DraftCardActions["changeIdentity"];
  onClose: () => void;
}) {
  const scope = identityScope(draft);
  const [brand, setBrand] = useState(draft.brand);
  const [manufacturerCode, setManufacturerCode] = useState(
    draft.manufacturerCode,
  );
  const [chosen, setChosen] = useState<Color[]>(() =>
    draft.colors.map(({ id, color, shade, additionalColor }) => ({
      id,
      color,
      shade,
      additionalColor,
    })),
  );
  const [separate, setSeparate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  const { showToast } = useToast();

  const typed = { brand, manufacturerCode };
  const existingModels = useExistingModels([draft, typed]);
  const current = existingModels.of(draft);
  const next = keyOf(typed) ? existingModels.of(typed) : [];
  const failed = current === null || next === null;

  // Models with the new name, and the other places of this model, e.g. drafts that wait for this one.
  const existing = (() => {
    if (!current || !next) return null;
    const own = current.find(({ id }) => id === draft.id)?.modelId ?? draft.id;
    const all =
      keyOf(typed) === keyOf(draft)
        ? current
        : [...next, ...current.filter(({ modelId }) => modelId === own)];
    return [...new Map(all.map((model) => [model.id, model])).values()];
  })();

  const change = {
    brand: brand.trim(),
    manufacturerCode: manufacturerCode.trim(),
    colors: chosen,
  };
  const problems = existing
    ? findIdentityProblems(draft, { ...change, separate }, existing)
    : [];
  const asksSeparate =
    existing &&
    findIdentityProblems(draft, { ...change, separate: false }, existing).some(
      ({ field }) => field === "separate",
    );
  const isUnchanged =
    change.brand === draft.brand &&
    change.manufacturerCode === draft.manufacturerCode &&
    chosen.every((color, index) => {
      const before = draft.colors[index];
      return (
        color.color === before.color &&
        color.shade === before.shade &&
        color.additionalColor === before.additionalColor
      );
    });

  const setColor = (id: string, patch: Partial<Color>) =>
    setChosen((before) =>
      before.map((color) => (color.id === id ? { ...color, ...patch } : color)),
    );

  const submit = async () => {
    setIsSaving(true);
    setRefusal(undefined);
    const input = { ...change, separate };
    const answer = await run(`identity:${JSON.stringify(input)}`, (basis) =>
      changeIdentity({ ...basis, draftId: draft.id, ...input }),
    ).finally(() => setIsSaving(false));
    if (!answer)
      return setRefusal(
        "Nie zapisano wcześniejszych zmian. Zamknij okno i spróbuj ponownie.",
      );
    if (!answer.ok) return setRefusal(answer.message);
    showToast("Zmieniono nazwę modelu i kolory.", "success");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isSaving && onClose()}>
      <DialogContent className="max-h-[90svh]! overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Marka, kod i kolory</DialogTitle>
          <DialogDescription>
            Można je zmienić tylko do pierwszego „Wystaw”. Po zmianie trzeba
            jeszcze raz sprawdzić tytuły.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="identity-brand">Marka</Label>
            <Input
              id="identity-brand"
              value={brand}
              maxLength={32}
              autoComplete="off"
              disabled={scope !== "all"}
              onChange={(event) => setBrand(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="identity-code">Kod producenta</Label>
            <Input
              id="identity-code"
              value={manufacturerCode}
              maxLength={32}
              autoComplete="off"
              disabled={scope !== "all"}
              onChange={(event) => setManufacturerCode(event.target.value)}
            />
          </div>
        </div>
        {scope === "colors" && (
          <p className="text-sm text-muted-foreground">
            Marka i kod są takie jak w modelu, do którego należy kolor.
          </p>
        )}
        {!colors && (
          <p className="text-sm text-destructive">
            Allegro nie podało listy kolorów. Odśwież stronę.
          </p>
        )}
        {chosen.map((color, index) => {
          const shades =
            colors?.colorsWithShades.find(
              (other) => other.color === color.color,
            )?.shades ?? [];
          const number = chosen.length > 1 ? ` ${index + 1}` : "";
          const problem = problems.find((other) => other.colorId === color.id);
          return (
            <div key={color.id} className="flex flex-col gap-1.5">
              <p className="text-sm font-medium">
                Kolor{number}: {variantName(color) || "nie wybrany"}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <SingleSearchBox
                  clear="none"
                  disabled={!colors}
                  aria-label={`Kolor główny${number}: ${color.color || "nie wybrano"}`}
                  placeholder={color.color || "Kolor główny"}
                  options={toOptions(colors?.colors ?? [])}
                  value={color.color}
                  onChange={(value) =>
                    setColor(color.id, { color: value, shade: undefined })
                  }
                />
                <SingleSearchBox
                  clear="item"
                  disabled={!colors || shades.length === 0}
                  aria-label={`Odcień${number}: ${color.shade || "nie wybrano"}`}
                  placeholder={color.shade || "Odcień"}
                  options={toOptions(shades)}
                  value={color.shade}
                  onChange={(shade) =>
                    setColor(color.id, { shade: shade || undefined })
                  }
                />
                <SingleSearchBox
                  clear="item"
                  disabled={!colors}
                  aria-label={`Kolor dodatkowy${number}: ${color.additionalColor || "nie wybrano"}`}
                  placeholder={color.additionalColor || "Kolor dodatkowy"}
                  options={toOptions(colors?.additionalColors ?? [])}
                  value={color.additionalColor}
                  onChange={(value) =>
                    setColor(color.id, { additionalColor: value || undefined })
                  }
                />
              </div>
              {problem && (
                <p className="text-sm text-destructive">{problem.message}</p>
              )}
            </div>
          );
        })}
        {asksSeparate && (
          <Label className="flex items-start gap-2 text-sm font-normal">
            <Checkbox
              checked={separate}
              onCheckedChange={(checked) => setSeparate(checked === true)}
            />
            Model o tej marce i kodzie już istnieje. Zostaw ten jako osobny.
          </Label>
        )}
        {problems
          .filter(({ colorId, field }) => !colorId && field !== "separate")
          .map(({ field, message }) => (
            <p key={field} className="text-sm text-destructive">
              {field === "brand" && message === "marka"
                ? "Wpisz markę."
                : field === "manufacturerCode"
                  ? "Wpisz kod producenta."
                  : message}
            </p>
          ))}
        {failed && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-destructive">
            Nie udało się sprawdzić, czy taki model już istnieje.
            <Button size="sm" onClick={existingModels.retry}>
              Spróbuj ponownie
            </Button>
          </p>
        )}
        {refusal && (
          <p role="alert" className="text-sm text-destructive">
            {refusal}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={isSaving} onClick={onClose}>
            Anuluj
          </Button>
          <Button
            variant="important"
            disabled={
              isSaving || !existing || isUnchanged || problems.length > 0
            }
            onClick={submit}
          >
            {isSaving ? "Zapisuję…" : "Zapisz"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
