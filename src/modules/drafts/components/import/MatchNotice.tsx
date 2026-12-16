"use client";

import { Check, CircleAlert, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { isSameColor, variantName } from "@/modules/drafts/colors";
import type { ExistingModel } from "@/modules/drafts/importRules";
import { modelKey } from "@/modules/drafts/modelKey";
import { moveColors, setDecision } from "@/modules/drafts/photoGroups";
import type { ImportCard, ImportDecision } from "@/modules/drafts/schemas";
import { colorLabel } from "./ImportColor";
import type { ImportState } from "./useImport";

/** Another card of this import, or a model on the server. */
type Option = {
  id: string;
  /** As it is called there: the card may have the same code in another spelling. */
  name: string;
  kind: "import" | ExistingModel["kind"];
  label: string;
  colors: ExistingModel["colors"];
  imageUrl: string | null;
};

const LABELS = {
  import: "model w tym imporcie",
  draft: "wersja robocza",
  product: "wystawiony model",
  legacy: "stary produkt",
} as const;

const modelName = ({
  brand,
  manufacturerCode,
}: Pick<ImportCard, "brand" | "manufacturerCode">) =>
  `${brand} ${manufacturerCode}`;

/** Earlier cards with the same brand and code: joining one moves the colors there (spec §3). */
function earlierOptions(card: ImportCard, cards: ImportCard[]): Option[] {
  const key = modelKey(card.brand, card.manufacturerCode);
  if (key === null) return [];
  return cards
    .slice(0, cards.indexOf(card))
    .filter((other) => modelKey(other.brand, other.manufacturerCode) === key)
    .map((other) => ({
      id: other.id,
      name: modelName(other),
      kind: "import",
      label: LABELS.import,
      colors: other.groups,
      imageUrl: null,
    }));
}

function result(card: ImportCard, option: Option): string {
  if (option.kind === "import")
    return "Ten sam kod ma inny model w tym imporcie.";
  if (option.kind === "product")
    return "Powstanie wersja robocza tylko z nowym kolorem.";
  const same = card.groups.filter(
    (group) =>
      group.color && option.colors.some((color) => isSameColor(color, group)),
  );
  return same.length > 0
    ? `Zdjęcia dołączą do istniejącego koloru: ${same.map(colorLabel).join("; ")}.`
    : "Kolor dołączy do tej wersji roboczej.";
}

/** What the card found under its brand and code, and the choice that has to be made (spec §3). */
export default function MatchNotice({
  state,
  card,
}: {
  state: ImportState;
  card: ImportCard;
}) {
  const lookup = state.lookupOf(card);
  if (lookup.kind === "failed")
    return (
      <Alert variant="destructive" className="flex-wrap">
        <CircleAlert aria-hidden />
        <span className="flex-1">
          Nie udało się sprawdzić, czy model {modelName(card)} już istnieje.
        </span>
        <Button size="sm" onClick={() => state.retryLookup(card)}>
          Spróbuj ponownie
        </Button>
      </Alert>
    );
  if (lookup.kind === "loading") return null;

  const open = lookup.models.filter(({ kind }) => kind !== "legacy");
  const options: Option[] = [
    ...earlierOptions(card, state.cards),
    ...open.map((model) => ({
      ...model,
      name: modelName(model),
      label: LABELS[model.kind],
    })),
  ];
  const published = open
    .filter(({ kind }) => kind === "product")
    .flatMap(({ colors }) => colors);
  const twin = card.groups.find(
    (group) =>
      group.color && published.some((color) => isSameColor(color, group)),
  );
  const { decision } = card;
  const decide = (next: ImportDecision | null) =>
    state.change((cards) => setDecision(cards, card.id, next));
  const disabled = state.isReadOnly;
  const change = (
    <Button
      variant="link"
      size="sm"
      disabled={disabled}
      onClick={() => decide(null)}
    >
      Zmień
    </Button>
  );

  if (twin)
    return (
      <Alert variant="destructive">
        <CircleAlert aria-hidden />
        <span>
          Kolor {colorLabel(twin)} jest już wystawiony w modelu{" "}
          {modelName(card)}. Nie da się go utworzyć drugi raz. Popraw kolor albo
          kod.
        </span>
      </Alert>
    );
  if (options.length === 0)
    return lookup.models.length > 0 ? (
      <Alert>
        <TriangleAlert aria-hidden />
        <span>
          Stary produkt z importu ma ten sam kod. Powstanie nowy, pełny model.
          Stare oferty zostaną bez zmian.
        </span>
      </Alert>
    ) : null;

  const chosen =
    decision?.kind === "join"
      ? options.find(
          ({ kind, id }) => kind === decision.target && id === decision.id,
        )
      : undefined;
  if (chosen)
    return (
      <Alert className="flex-wrap">
        <Check aria-hidden />
        <span className="flex-1">
          {chosen.kind === "product"
            ? "Nowy kolor wystawionego modelu"
            : "Dołączy do wersji roboczej"}{" "}
          {chosen.name}. {result(card, chosen)}
        </span>
        {change}
      </Alert>
    );
  if (decision?.kind === "separate")
    return (
      <Alert className="flex-wrap">
        <TriangleAlert aria-hidden />
        <span className="flex-1">
          Powstanie osobny model, choć {options[0]?.label} ma ten sam kod.
        </span>
        {change}
      </Alert>
    );

  return (
    <div className="flex flex-col items-end gap-1">
      {options.map((option) => (
        <Alert key={option.id} className="flex-wrap">
          {option.imageUrl && (
            // biome-ignore lint/performance/noImgElement: a small picture of the found model from our storage
            <img
              src={option.imageUrl}
              alt=""
              loading="lazy"
              className="size-10 rounded-xs object-cover"
            />
          )}
          <span className="flex-1">
            <b>
              {option.name}: {option.label}
            </b>{" "}
            (
            {option.colors
              .map((color) => variantName(color) || "bez koloru")
              .join(", ")}
            ). {result(card, option)}
          </span>
          <Button
            variant="important"
            size="sm"
            disabled={disabled}
            onClick={() => {
              if (option.kind === "import")
                state.change((cards) =>
                  moveColors(
                    cards,
                    card.groups.map(({ id }) => id),
                    option.id,
                  ),
                );
              else if (option.kind !== "legacy")
                decide({ kind: "join", target: option.kind, id: option.id });
            }}
          >
            {option.kind === "product"
              ? "Dodaj jako nowy kolor"
              : option.kind === "import"
                ? "Połącz modele"
                : "Dołącz"}
          </Button>
        </Alert>
      ))}
      <Button
        variant="link"
        size="sm"
        disabled={disabled}
        onClick={() => decide({ kind: "separate" })}
      >
        Nie, utwórz osobny model
      </Button>
    </div>
  );
}
