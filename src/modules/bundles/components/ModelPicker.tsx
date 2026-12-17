"use client";

import { LoaderCircle } from "lucide-react";
import { memo, useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { BAD, SPIN } from "@/modules/background-actions/components/list/status";
import type { Season } from "@/modules/catalog/schemas";
import type { Candidate, Proposal } from "../schemas";
import { capitalize, inBundlesLabel } from "./format";
import { modelMeta, Sizes, Thumb } from "./ModelParts";
import { type PickerOption, pickerOptions, proposalSizes } from "./model";
import type { PickerTarget } from "./ProposalDetails";

/** Memoized: typing in the search only adds and removes rows, also with a few hundred models. */
const Option = memo(function Option({
  option: { candidate, offSeason },
  sizes,
  saving,
  busy,
  onChoose,
}: {
  option: PickerOption;
  sizes: string;
  saving: boolean;
  /** This model was clicked and is being saved. */
  busy: boolean;
  onChoose: (candidate: Candidate) => void;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)_7rem_auto] items-center gap-4 border-t py-2.5 text-sm [contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]">
      <div className="flex min-w-0 items-center gap-2.5">
        <Thumb url={candidate.imageUrl} small />
        <div className="min-w-0">
          <p className="truncate font-medium">{candidate.name}</p>
          <p className="text-xs text-muted-foreground">
            {capitalize(candidate.category.name)}
            {offSeason && " (poza sezonem)"}, {modelMeta(candidate)}
          </p>
        </div>
      </div>
      <Sizes model={candidate} sizes={sizes.split("|")} />
      <span className="text-xs text-muted-foreground">
        {inBundlesLabel(candidate.bundleCount)}
      </span>
      <Button
        type="button"
        size="sm"
        className="aria-disabled:cursor-default aria-disabled:opacity-50"
        aria-disabled={saving}
        aria-busy={busy}
        aria-label={`Wybierz: ${candidate.name}`}
        onClick={() => {
          if (!saving) onChoose(candidate);
        }}
      >
        {busy && <LoaderCircle aria-hidden className={SPIN} />}
        Wybierz
      </Button>
    </li>
  );
});

function title(target: PickerTarget): string {
  if (target.kind === "addCategory") return "Dodaj kategorię";
  return `${target.kind === "change" ? "Zmień" : "Dodaj"} model: ${target.categoryName}`;
}

/**
 * The window "Zmień" and "Dodaj". It shows the proposal as it is now; the choice closes it only after the server saved
 * it, a refusal stays in it.
 */
export default function ModelPicker({
  open,
  target,
  proposal,
  candidates,
  season,
  saving,
  chosen,
  error,
  onChoose,
  onClose,
  onCloseAutoFocus,
}: {
  open: boolean;
  /** Stays while the window closes. */
  target: PickerTarget;
  /** Missing when the proposal left the list while the window was open. */
  proposal: Proposal | undefined;
  candidates: Candidate[];
  season: Season;
  saving: boolean;
  /** The model being saved. */
  chosen: string | null;
  error: string | null;
  onChoose: (candidate: Candidate) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const category = target.kind === "addCategory" ? undefined : target.category;
  const options = useMemo(
    () =>
      proposal ? pickerOptions(proposal, candidates, season, category) : [],
    [proposal, candidates, season, category],
  );
  const needle = deferred.trim().toLocaleLowerCase("pl");
  const shown = useMemo(
    () =>
      needle
        ? options.filter(({ candidate }) =>
            `${candidate.category.name} ${candidate.name}`
              .toLocaleLowerCase("pl")
              .includes(needle),
          )
        : options,
    [options, needle],
  );
  // One string, so the memoized rows do not change with every render.
  const sizes = proposal ? proposalSizes(proposal).join("|") : "";
  const root = proposal?.model.category.rootCategory;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[calc(100svh-4rem)]! md:max-w-[46rem]"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="pr-10">
          <DialogTitle>{title(target)}</DialogTitle>
          <DialogDescription>
            {root && `${capitalize(root)}. `}
            {target.kind === "addCategory"
              ? "Kategorie spoza sezonu są na końcu."
              : "Na górze najlepiej dostępne w rozmiarach nowego modelu."}
          </DialogDescription>
        </DialogHeader>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Szukaj modelu"
          aria-label="Szukaj modelu"
          className="max-w-none shrink-0"
        />
        {(error || !proposal) && (
          <p role="alert" className={cn("text-sm", BAD)}>
            {error ?? "Tej propozycji nie ma już na liście."}
          </p>
        )}
        <div className="max-h-96 min-h-24 overflow-y-auto">
          {shown.length > 0 ? (
            <ul className="m-0 list-none p-0">
              {shown.map((option) => (
                <Option
                  key={option.candidate.key}
                  option={option}
                  sizes={sizes}
                  saving={saving}
                  busy={chosen === option.candidate.key}
                  onChoose={onChoose}
                />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-sm text-muted-foreground">
              Brak innych dostępnych modeli.
            </p>
          )}
        </div>
        <p role="status" className="sr-only">
          {needle ? `Pasujące modele: ${shown.length}` : ""}
        </p>
      </DialogContent>
    </Dialog>
  );
}
