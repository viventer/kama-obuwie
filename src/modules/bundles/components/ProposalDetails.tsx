import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Season } from "@/modules/catalog/schemas";
import {
  type Candidate,
  MAX_CATEGORIES,
  MAX_MODELS_IN_SLOT,
  type Proposal,
} from "../schemas";
import { capitalize, categoryLabel, pluralForm } from "./format";
import { modelMeta, Sizes, Thumb } from "./ModelParts";
import {
  categoryCount,
  pendingRemovals,
  pickerOptions,
  proposalSizes,
  type SlotChange,
} from "./model";

/** What the window of a model is opened for. */
export type PickerTarget = {
  key: string;
} & (
  | { kind: "change"; category: string; categoryName: string; from: string }
  | { kind: "add"; category: string; categoryName: string }
  | { kind: "addCategory" }
);

/** Ids of the buttons the focus returns to after a change. */
export const changeButtonId = (key: string, category: string, index: number) =>
  `bundle-change-${key}-${category}-${index}`;
export const addCategoryId = (key: string) => `bundle-addcat-${key}`;

const INERT = "aria-disabled:cursor-default aria-disabled:opacity-50";

function ModelLine({
  model,
  sizes,
  children,
}: {
  model: Candidate | Proposal["model"];
  sizes: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-8 grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] items-center gap-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Thumb url={model.imageUrl} small />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{model.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {modelMeta(model)}
          </p>
        </div>
      </div>
      <Sizes model={model} sizes={sizes} />
      {children}
    </div>
  );
}

const Slot = ({
  label,
  note,
  children,
}: {
  label?: string;
  note?: string;
  children: React.ReactNode;
}) => (
  <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-4 border-t py-3">
    <div className="flex flex-col gap-1">
      {label && <span className="font-medium">{label}</span>}
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
    <div className="flex min-w-0 flex-col gap-3">{children}</div>
  </div>
);

/** "Zestaw 1: czarny, granatowy. Zestaw 2: różowy. Dobrane obuwie jest w obu takie samo." */
function partsText({ parts }: Proposal): string {
  const listed = parts
    .map(
      (part) =>
        `Zestaw ${part.number}: ${part.colours.join(", ")}${part.published ? " (opublikowany)" : ""}.`,
    )
    .join(" ");
  return `${listed} Dobrane obuwie jest ${parts.length === 2 ? "w obu" : "we wszystkich"} takie samo.`;
}

export default function ProposalDetails({
  proposal,
  candidates,
  season,
  saving,
  onPick,
  onRemove,
}: {
  proposal: Proposal;
  /** By model key. */
  candidates: ReadonlyMap<string, Candidate>;
  season: Season;
  /** A change is on its way: no other one can be made. */
  saving: boolean;
  onPick: (target: PickerTarget) => void;
  onRemove: (
    change: Extract<SlotChange, { kind: "remove" }>,
    button: HTMLElement,
  ) => void;
}) {
  const { key, model } = proposal;
  const sizes = proposalSizes(proposal);
  const all = [...candidates.values()];
  const pick = (target: PickerTarget) => {
    if (!saving) onPick(target);
  };
  const removals = pendingRemovals(proposal);
  const context = `w propozycji ${model.name}`;

  return (
    <div className="px-4 pb-4 pl-20">
      <Slot label={categoryLabel(model.category)} note="Nowy model">
        <ModelLine model={model} sizes={sizes}>
          <span className="text-xs text-muted-foreground">
            Zestaw widać tylko tutaj
          </span>
        </ModelLine>
        {proposal.parts.length > 1 && (
          <p className="text-sm text-muted-foreground">{partsText(proposal)}</p>
        )}
      </Slot>
      {proposal.slots.map((slot) => {
        const category = slot.category.allegroCategoryId;
        const categoryName = capitalize(slot.category.name);
        const canAdd =
          slot.modelKeys.length < MAX_MODELS_IN_SLOT &&
          pickerOptions(proposal, all, season, category).length > 0;
        return (
          <Slot key={category} label={categoryName}>
            {slot.modelKeys.map((modelKey, index) => {
              const chosen = candidates.get(modelKey);
              if (!chosen) return null;
              return (
                <ModelLine key={modelKey} model={chosen} sizes={sizes}>
                  <div className="flex gap-1">
                    <Button
                      id={changeButtonId(key, category, index)}
                      type="button"
                      variant="ghost"
                      size="sm"
                      className={INERT}
                      aria-disabled={saving}
                      aria-label={`Zmień ${chosen.name} ${context}`}
                      onClick={() =>
                        pick({
                          key,
                          kind: "change",
                          category,
                          categoryName,
                          from: modelKey,
                        })
                      }
                    >
                      Zmień
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className={INERT}
                      aria-disabled={saving}
                      aria-label={`Usuń ${chosen.name} ${context}`}
                      onClick={(event) => {
                        if (!saving)
                          onRemove(
                            { kind: "remove", category, from: modelKey },
                            event.currentTarget,
                          );
                      }}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </ModelLine>
              );
            })}
            {canAdd && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={`-ml-2.5 w-fit ${INERT}`}
                aria-disabled={saving}
                aria-label={`Dodaj drugi model, ${categoryName}, ${context}`}
                onClick={() =>
                  pick({ key, kind: "add", category, categoryName })
                }
              >
                <Plus aria-hidden />
                Dodaj drugi model
              </Button>
            )}
          </Slot>
        );
      })}
      {categoryCount(proposal) < MAX_CATEGORIES && (
        <Slot>
          <Button
            id={addCategoryId(key)}
            type="button"
            size="sm"
            className={`w-fit ${INERT}`}
            aria-disabled={saving}
            aria-label={`Dodaj kategorię ${context}`}
            onClick={() => pick({ key, kind: "addCategory" })}
          >
            <Plus aria-hidden />
            Dodaj kategorię
          </Button>
        </Slot>
      )}
      {removals.length > 0 && (
        <div className="mt-1 flex flex-col gap-2 border-t pt-3 text-sm">
          {removals.map((bundle) => {
            const others = bundle.otherModels.map(({ name }) => name);
            return (
              <div key={bundle.id}>
                <p>
                  <span className="font-medium">Do usunięcia:</span>{" "}
                  automatyczny zestaw Allegro z produktem „{bundle.with}”.
                </p>
                {others.length > 0 && (
                  <p className="text-muted-foreground">
                    Wyświetla się też w: {others.join(", ")}.{" "}
                    {pluralForm(others.length, [
                      "Ten model zostanie bez zestawu i pojawi się",
                      "Te modele zostaną bez zestawu i pojawią się",
                      "Te modele zostaną bez zestawu i pojawią się",
                    ])}{" "}
                    przy następnym sprawdzeniu.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
