"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/useToast";
import { SingleSearchBox } from "@/modules/catalog/components/form/SingleSearchSelect";
import type { AllegroShoeColors } from "@/modules/catalog/schemas";
import { variantName } from "@/modules/drafts/colors";
import type { RunOperation } from "@/modules/drafts/hooks/useDraftCard";
import { findIdentityProblems } from "@/modules/drafts/importRules";
import { type ExistingModel, modelKey } from "@/modules/drafts/modelKey";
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
  const [chosen, setChosen] = useState<Color[]>(() =>
    draft.colors.map(({ id, color, shade, additionalColor }) => ({
      id,
      color,
      shade,
      additionalColor,
    })),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  const { showToast } = useToast();

  // The model has this brand and code already, so the other places of its colors are among the models. Without a code
  // nobody else can have them.
  const existingModels = useExistingModels([draft]);
  const found = keyOf(draft) ? existingModels.of(draft) : [];
  const failed = found === null;
  const existing = found ?? null;

  const problems = existing
    ? findIdentityProblems(draft, { colors: chosen }, existing)
    : [];
  const isUnchanged = chosen.every((color, index) => {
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
    const input = { colors: chosen };
    const answer = await run(`identity:${JSON.stringify(input)}`, (basis) =>
      changeIdentity({ ...basis, draftId: draft.id, ...input }),
    ).finally(() => setIsSaving(false));
    if (!answer)
      return setRefusal(
        "Nie zapisano wcześniejszych zmian. Zamknij okno i spróbuj ponownie.",
      );
    if (!answer.ok) return setRefusal(answer.message);
    showToast("Zmieniono kolory.", "success");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isSaving && onClose()}>
      <DialogContent className="max-h-[90svh]! overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Kolory</DialogTitle>
          <DialogDescription>
            Można je zmienić tylko do pierwszego „Wystaw”. Po zmianie trzeba
            jeszcze raz sprawdzić tytuły.
          </DialogDescription>
        </DialogHeader>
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
        {failed && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-destructive">
            Nie udało się sprawdzić, czy taki model już istnieje.
            <Button onClick={existingModels.retry}>Spróbuj ponownie</Button>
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
