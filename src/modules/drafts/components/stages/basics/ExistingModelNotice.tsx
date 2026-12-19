"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { variantName } from "@/modules/drafts/colors";
import { findJoinProblems } from "@/modules/drafts/importRules";
import {
  draftName,
  type ExistingModel,
  isModelName,
  otherModelsOf,
} from "@/modules/drafts/modelKey";
import type { ProductDraftWithId } from "@/modules/drafts/schemas";

const KIND_LABELS = {
  draft: "wersja robocza",
  product: "wystawiony model",
  legacy: "stary produkt",
} as const;

const colorsOf = (model: ExistingModel): string =>
  model.colors.map((color) => variantName(color) || "bez koloru").join(", ");

const nameOf = ({ brand, manufacturerCode }: ExistingModel): string =>
  [brand, manufacturerCode].filter(Boolean).join(" ");

function Picture({ url }: { url: string | null }) {
  return url ? (
    // biome-ignore lint/performance/noImgElement: a small picture of the found model from our storage
    <img
      src={url}
      alt=""
      loading="lazy"
      className="size-10 shrink-0 rounded-xs object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="size-10 shrink-0 rounded-xs bg-foreground/10"
    />
  );
}

/** What joining does, in the words of the dialog. */
function consequence(model: ExistingModel, draft: ProductDraftWithId): string {
  const name = nameOf(model);
  if (model.kind === "product")
    return `Ta wersja robocza (${draftName(draft)}) stanie się nowym kolorem modelu ${name}. Zostają kolory i zdjęcia. Tabela rozmiarów, ceny, parametry, opis i ustawienia ofert przejdą z modelu, a liczby par trzeba wpisać od nowa.`;
  return `Kolory i zdjęcia przejdą do wersji roboczej ${name}, a ta wersja robocza (${draftName(draft)}) zostanie usunięta razem z cenami, tabelą rozmiarów, parametrami i opisem.`;
}

/**
 * Dane podstawowe: models that already have this brand and code. Each open one can be joined as a new color, or the
 * person confirms that this one is a separate model. Old products of the import only warn.
 */
export default function ExistingModelNotice({
  draft,
  models,
  disabled,
  join,
  setSeparate,
}: {
  draft: ProductDraftWithId;
  /** From the card: null until they are known. */
  models: ExistingModel[] | null;
  disabled: boolean;
  /** The message of a refusal, or null when it worked and the card moves on. */
  join(model: ExistingModel): Promise<string | null>;
  /** "To osobny model", and its undo. */
  setSeparate(isSeparate: boolean): void;
}) {
  const [asked, setAsked] = useState<ExistingModel>();
  const [isJoining, setIsJoining] = useState(false);
  const [refusal, setRefusal] = useState<string>();

  if (!models) return null;
  const others = otherModelsOf(draft, models);
  const legacy = models.filter(({ kind }) => kind === "legacy");
  const isSeparate =
    isModelName(draft.manufacturerCode) &&
    draft.separateModelKey === draft.modelKey;
  if (others.length === 0 && legacy.length === 0) return null;

  const close = () => {
    if (isJoining) return;
    setAsked(undefined);
    setRefusal(undefined);
  };
  const confirm = async (model: ExistingModel) => {
    setIsJoining(true);
    setRefusal(undefined);
    const message = await join(model).finally(() => setIsJoining(false));
    if (message) setRefusal(message);
    else setAsked(undefined);
  };

  return (
    <div data-field="existingModel" className="flex flex-col gap-2">
      {others.length > 0 &&
        (isSeparate ? (
          <Alert className="flex-wrap">
            <Check aria-hidden />
            <span className="flex-1">
              Potwierdzono, że to osobny model, choć {nameOf(others[0])} ma ten
              sam kod.
            </span>
            <Button
              variant="link"
              disabled={disabled}
              onClick={() => setSeparate(false)}
            >
              Cofnij
            </Button>
          </Alert>
        ) : (
          <div className="flex flex-col gap-2 rounded-xs border border-destructive/40 bg-card p-3">
            <p className="text-sm font-medium">
              Model o tym kodzie już istnieje. Dołącz do niego ten model, zmień
              kod albo potwierdź, że to osobny model.
            </p>
            {others.map((model) => {
              const problems = findJoinProblems(draft, model, models);
              return (
                <div key={`${model.kind}:${model.id}`} className="flex gap-3">
                  <Picture url={model.imageUrl} />
                  <div className="min-w-0 flex-1 text-sm">
                    <b>{nameOf(model)}</b>: {KIND_LABELS[model.kind]}
                    <span className="block text-muted-foreground">
                      Kolory: {colorsOf(model) || "brak"}
                    </span>
                    {problems.map((problem) => (
                      <span key={problem} className="block text-destructive">
                        {problem}
                      </span>
                    ))}
                  </div>
                  <Button
                    variant="important"
                    className="self-start"
                    disabled={disabled || problems.length > 0}
                    onClick={() => setAsked(model)}
                  >
                    Dołącz jako nowy kolor
                  </Button>
                </div>
              );
            })}
            <Button
              variant="outline"
              className="self-start"
              disabled={disabled}
              onClick={() => setSeparate(true)}
            >
              To osobny model
            </Button>
          </div>
        ))}
      {legacy.map((model) => (
        <Alert key={model.id} className="flex-wrap">
          <Picture url={model.imageUrl} />
          <span className="flex-1">
            Stary produkt z importu ma ten kod: {nameOf(model)}. Powstanie nowy
            model, stare oferty zostają bez zmian.
          </span>
        </Alert>
      ))}
      {asked && (
        <Dialog open onOpenChange={(isOpen) => !isOpen && close()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dołączyć jako nowy kolor?</DialogTitle>
              <DialogDescription>{consequence(asked, draft)}</DialogDescription>
            </DialogHeader>
            {refusal && (
              <p role="alert" className="text-sm text-destructive">
                {refusal}
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" disabled={isJoining} onClick={close}>
                Anuluj
              </Button>
              <Button
                variant="important"
                disabled={isJoining}
                onClick={() => void confirm(asked)}
              >
                {isJoining ? "Dołączam…" : "Dołącz"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
