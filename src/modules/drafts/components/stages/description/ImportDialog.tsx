"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getImageUrl } from "@/lib/image-url";
import { normalizeForSearch } from "@/lib/text";
import { listProductsForDescriptionImportAction } from "@/modules/catalog/actions";
import type { Description } from "@/modules/catalog/schemas";
import { getDraftDescriptionsAction } from "@/modules/drafts/actions";
import { draftName } from "@/modules/drafts/modelKey";

/** More than this is narrowed by searching. */
const SHOWN = 30;

export type ImportSource = {
  /** Brand and code. */
  name: string;
  rows: Description;
};

type Model = ImportSource & {
  key: string;
  /** The kind of shoe and where the model is. */
  details: string;
  photo: string | null;
  search: string;
};

/** Null while it loads. */
type Loaded = Model[] | "failed" | null;

function modelOf(
  key: string,
  categories: Array<{ id?: string; name: string }>,
  state: string,
  {
    id,
    brand,
    manufacturerCode,
    categoryId,
    photo,
    rows,
  }: {
    id: string;
    brand?: string;
    manufacturerCode: string;
    categoryId?: string;
    photo: string | null;
    rows: Description;
  },
): Model {
  const name = draftName({ id, brand: brand ?? "", manufacturerCode });
  const category = categories.find(({ id }) => id === categoryId)?.name;
  return {
    key,
    name,
    rows,
    photo,
    details: [category, state].filter(Boolean).join(", "),
    search: normalizeForSearch(`${name} ${category ?? ""}`),
  };
}

/**
 * The models with a description: the drafts in work and those already listed. Each of the two is read on its own, so
 * one that fails leaves the other.
 */
export default function ImportDialog({
  draftId,
  categories,
  replaces,
  onImport,
  onClose,
}: {
  /** The current one, which is not offered. */
  draftId: string;
  categories: Array<{ id?: string; name: string }>;
  /** There is something in the current description. */
  replaces: boolean;
  onImport(source: ImportSource): void;
  onClose(): void;
}) {
  const [inWork, setInWork] = useState<Loaded>(null);
  const [listed, setListed] = useState<Loaded>(null);
  const [query, setQuery] = useState("");
  const [chosenKey, setChosenKey] = useState<string>();

  const loadInWork = useCallback(async () => {
    setInWork(null);
    const result = await getDraftDescriptionsAction({ draftId }).catch(
      () => null,
    );
    if (!result?.ok) return setInWork("failed");
    setInWork(
      result.data.map((draft) =>
        modelOf(`draft:${draft.id}`, categories, "wersja robocza", {
          ...draft,
          photo: draft.thumbUrl,
        }),
      ),
    );
  }, [draftId, categories]);

  const loadListed = useCallback(async () => {
    setListed(null);
    const result = await listProductsForDescriptionImportAction({
      type: "obuwie",
    }).catch(() => null);
    if (!result?.ok) return setListed("failed");
    setListed(
      result.data.flatMap((product) =>
        product.description?.length
          ? [
              modelOf(`product:${product.id}`, categories, "wystawiony", {
                ...product,
                photo: product.samplePhoto
                  ? getImageUrl(product.samplePhoto)
                  : null,
                rows: product.description,
              }),
            ]
          : [],
      ),
    );
  }, [categories]);

  useEffect(() => {
    void loadInWork();
    void loadListed();
  }, [loadInWork, loadListed]);

  const isLoading = inWork === null || listed === null;
  const failures = [
    {
      isFailed: inWork === "failed",
      message: "Nie udało się pobrać wersji roboczych.",
      retry: loadInWork,
    },
    {
      isFailed: listed === "failed",
      message: "Nie udało się pobrać wystawionych modeli.",
      retry: loadListed,
    },
  ].filter(({ isFailed }) => isFailed);
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  const found = [inWork, listed]
    .flatMap((models) => (Array.isArray(models) ? models : []))
    .filter((model) => words.every((word) => model.search.includes(word)));
  const chosen = found.find(({ key }) => key === chosenKey);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[min(90svh,40rem)] flex-col sm:max-w-xl">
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
          {failures.map(({ message, retry }) => (
            <Alert
              key={message}
              variant="destructive"
              role="alert"
              className="mb-2 flex-wrap"
            >
              <span className="grow">{message}</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => void retry()}
              >
                Spróbuj ponownie
              </Button>
            </Alert>
          ))}
          {isLoading && (
            <p role="status" className="text-sm text-muted-foreground">
              Pobieram modele…
            </p>
          )}
          {!isLoading && failures.length === 0 && found.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nie ma takiego modelu.
            </p>
          )}
          <ul className="flex flex-col gap-1">
            {found.slice(0, SHOWN).map((model) => (
              <li key={model.key}>
                <button
                  type="button"
                  aria-pressed={model.key === chosenKey}
                  onClick={() => setChosenKey(model.key)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xs p-2 text-left outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground/15"
                >
                  <span className="relative block size-12 shrink-0 overflow-hidden rounded-xs bg-muted">
                    {model.photo && (
                      <Image
                        src={model.photo}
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
                      {model.details}
                    </span>
                  </span>
                  {model.key === chosenKey && <Check aria-hidden />}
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
        <DialogDescription>
          Przejdą teksty, układ sekcji i numery zdjęć. Specyfikacja zostanie z
          tego modelu.
          {replaces && " Zastąpią obecny opis, ale da się to cofnąć."}
        </DialogDescription>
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
