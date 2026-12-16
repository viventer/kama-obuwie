"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getImageUrl } from "@/lib/image-url";
import { normalizeForSearch } from "@/lib/text";
import { listProductsForDescriptionImportAction } from "@/modules/catalog/actions";
import type { Description } from "@/modules/catalog/schemas";

/** More than this is narrowed by searching. */
const SHOWN = 30;

export type ImportSource = {
  /** Brand and code. */
  name: string;
  rows: Description;
};

type Model = ImportSource & {
  id: string;
  category: string;
  photo?: string;
  search: string;
};

/** The models with a description: those already listed. A draft of another model is not among them. */
export default function ImportDialog({
  categories,
  replaces,
  onImport,
  onClose,
}: {
  categories: Array<{ id?: string; name: string }>;
  /** There is something in the current description. */
  replaces: boolean;
  onImport(source: ImportSource): void;
  onClose(): void;
}) {
  // Null: loading. "failed": no answer.
  const [models, setModels] = useState<Model[] | "failed" | null>(null);
  const [query, setQuery] = useState("");
  const [chosenId, setChosenId] = useState<string>();

  const load = useCallback(async () => {
    setModels(null);
    const result = await listProductsForDescriptionImportAction({
      type: "obuwie",
    }).catch(() => null);
    if (!result?.ok) return setModels("failed");
    setModels(
      result.data.flatMap((product) => {
        if (!product.description?.length) return [];
        const name =
          `${product.brand ?? ""} ${product.manufacturerCode}`.trim();
        const category =
          categories.find(({ id }) => id === product.categoryId)?.name ?? "";
        return [
          {
            id: product.id,
            name,
            category,
            photo: product.samplePhoto,
            rows: product.description,
            search: normalizeForSearch(`${name} ${category}`),
          },
        ];
      }),
    );
  }, [categories]);
  useEffect(() => {
    void load();
  }, [load]);

  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  const found = Array.isArray(models)
    ? models.filter((model) =>
        words.every((word) => model.search.includes(word)),
      )
    : [];
  const chosen = found.find(({ id }) => id === chosenId);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90svh] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Importuj opis z innego modelu</DialogTitle>
        </DialogHeader>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Szukaj: marka, kod, rodzaj buta"
          aria-label="Szukaj modelu"
          autoComplete="off"
          className="max-w-none"
        />
        <div className="scrollbar min-h-0 flex-1 overflow-y-auto">
          {models === null && (
            <p role="status" className="text-sm text-muted-foreground">
              Pobieram modele…
            </p>
          )}
          {models === "failed" && (
            <Alert variant="destructive" role="alert" className="flex-wrap">
              <span className="grow">Nie udało się pobrać modeli.</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void load()}
              >
                Spróbuj ponownie
              </Button>
            </Alert>
          )}
          {Array.isArray(models) && found.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nie ma takiego modelu.
            </p>
          )}
          <ul className="flex flex-col gap-1">
            {found.slice(0, SHOWN).map((model) => (
              <li key={model.id}>
                <button
                  type="button"
                  aria-pressed={model.id === chosenId}
                  onClick={() => setChosenId(model.id)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xs p-2 text-left outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground/15"
                >
                  <span className="relative block size-12 shrink-0 overflow-hidden rounded-xs bg-muted">
                    {model.photo && (
                      <Image
                        src={getImageUrl(model.photo)}
                        alt=""
                        fill
                        unoptimized
                        className="object-contain"
                      />
                    )}
                  </span>
                  <span className="min-w-0 grow">
                    <b className="block">{model.name}</b>
                    <span className="text-sm text-muted-foreground">
                      {model.category}
                    </span>
                  </span>
                  {model.id === chosenId && <Check aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
          {found.length > SHOWN && (
            <p className="mt-2 text-sm text-muted-foreground">
              Pokazano {SHOWN} z {found.length}. Zawęź wyszukiwanie.
            </p>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Przejdą teksty, układ sekcji i numery zdjęć. Specyfikacja zostanie z
          tego modelu.
          {replaces && " Zastąpią obecny opis, ale da się to cofnąć."}
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Anuluj
          </Button>
          <Button
            type="button"
            variant="important"
            disabled={!chosen}
            onClick={() => chosen && onImport(chosen)}
          >
            {chosen ? `Importuj z ${chosen.name}` : "Importuj"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
