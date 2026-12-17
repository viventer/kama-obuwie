"use client";

import { Lock, Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SingleSearchBox } from "@/modules/catalog/components/form/SingleSearchSelect";
import type { SizingTableWithId } from "@/modules/catalog/schemas";
import { variantName } from "@/modules/drafts/colors";
import { withPurchasePrice } from "@/modules/drafts/prices";
import type {
  DraftBasics,
  DraftColor,
  DraftStock,
  StageData,
} from "@/modules/drafts/schemas";
import {
  inheritsModel,
  isFieldDisabled,
  sizesInStock,
  sizesOf,
  stockOf,
} from "@/modules/drafts/stages";
import { plural } from "../card/summaries";
import PriceField from "./basics/PriceField";
import SizingTableDialog from "./basics/SizingTableDialog";
import StockTable from "./basics/StockTable";
import type { StageProps } from "./types";

const comma = (value: number) => String(value).replace(".", ",");

/** "36–41, wkładka 23–25,5 cm" */
function about({ insoleLengths }: SizingTableWithId): string {
  const [first] = insoleLengths;
  const last = insoleLengths.at(-1);
  if (!first || !last) return "bez rozmiarów";
  return `${first.size}–${last.size}, wkładka ${comma(first.insoleLength)}–${comma(last.insoleLength)} cm`;
}

export default function BasicsStage(props: StageProps<"basics">) {
  const { draft, context, lists, disabled, only, save, setHint } = props;
  const { basics, colors } = draft;
  /** The id of the table being fixed, or "new". */
  const [editing, setEditing] = useState<string>();
  const [isJoining, setIsJoining] = useState(false);

  const inherits = inheritsModel(draft);
  const sizes = sizesOf(context.sizingTable);
  // A table without a name is an unfinished one of the old screen.
  const tables = lists.sizingTables
    .filter(({ name }) => name !== "")
    .sort((a, b) => a.name.localeCompare(b.name, "pl"));
  const selected = lists.sizingTables.find(
    ({ id }) => id === basics.sizingTableId,
  );
  const nameOf = (color: DraftColor) => variantName(color) || "kolor bez nazwy";

  const change = (
    next: (current: StageData<"basics">) => StageData<"basics">,
  ) => void save(next);
  const setBasics = (patch: Partial<DraftBasics>) =>
    change((current) => ({
      ...current,
      basics: { ...current.basics, ...patch },
    }));

  const setPairs = (rowId: string, size: string, pairs: number | null) =>
    change((current) =>
      rowId === "shared"
        ? {
            ...current,
            basics: {
              ...current.basics,
              stock: { ...current.basics.stock, [size]: pairs },
            },
          }
        : {
            ...current,
            colors: current.colors.map((color) =>
              color.id === rowId
                ? { ...color, stock: { ...color.stock, [size]: pairs } }
                : color,
            ),
          },
    );

  const split = () =>
    change((current) => ({
      basics: { ...current.basics, stockPerColor: true },
      colors: current.colors.map((color) => ({
        ...color,
        stock: { ...current.basics.stock },
      })),
    }));

  const join = (stock: DraftStock) => {
    setIsJoining(false);
    change((current) => ({
      basics: { ...current.basics, stockPerColor: false, stock },
      colors: current.colors.map(({ id }) => ({ id })),
    }));
  };
  const askJoin = () => {
    const [first] = colors;
    const isSame = colors.every((color) =>
      sizes.every(
        (size) =>
          (color.stock?.[size] ?? null) === (first.stock?.[size] ?? null),
      ),
    );
    if (isSame) join(first.stock ?? {});
    else setIsJoining(true);
  };

  const rows = basics.stockPerColor
    ? colors.map((color) => ({
        id: color.id,
        label: nameOf(color),
        stock: color.stock ?? {},
        isEmpty: sizes.every((size) => color.stock?.[size] === 0),
      }))
    : [
        {
          id: "shared",
          label: colors.length > 1 ? "Każdy kolor" : nameOf(colors[0]),
          stock: basics.stock,
          isEmpty: false,
        },
      ];

  const offers = colors.reduce(
    (sum, color) => sum + sizesInStock(draft, color, sizes).length,
    0,
  );
  const pairsOf = (color: DraftColor) =>
    sizes.reduce((sum, size) => sum + (stockOf(draft, color)[size] ?? 0), 0);
  const total = colors.reduce((sum, color) => sum + pairsOf(color), 0);
  const without = (color: DraftColor) =>
    sizes.filter((size) => stockOf(draft, color)[size] === 0);
  const withoutText = basics.stockPerColor
    ? colors
        .filter((color) => without(color).length > 0)
        .map((color) => `${nameOf(color)} ${without(color).join(", ")}`)
        .join("; ")
    : without(colors[0]).join(", ");

  const isAllZeros =
    sizes.length > 0 &&
    colors.every((color) => without(color).length === sizes.length);
  useEffect(() => {
    setHint(
      isAllZeros
        ? "Same zera: etap można zakończyć, ale modelu nie da się wystawić."
        : null,
    );
  }, [isAllZeros, setHint]);

  const isTableDisabled = isFieldDisabled(props, "sizingTableId") || inherits;
  // Also an inherited table: without it on Allegro the color cannot be published.
  const canFixTable =
    !disabled &&
    selected &&
    (only ? only === "sizingTableId" || only === "all" : !selected.allegroId);

  return (
    <>
      <div className="grid gap-4 rounded-xs border bg-card p-4 md:grid-cols-3">
        <PriceField
          field="purchasePrice"
          label="Cena zakupu"
          value={basics.purchasePrice}
          disabled={isFieldDisabled(props, "purchasePrice")}
          hint={inherits ? "Podpowiedziana z modelu" : undefined}
          onChange={(purchasePrice) =>
            // "Popraw" of the purchase price alone keeps the suggested price, which is locked then.
            isFieldDisabled(props, "suggestedPrice")
              ? setBasics({ purchasePrice })
              : change((current) => ({
                  ...current,
                  basics: withPurchasePrice(current.basics, purchasePrice),
                }))
          }
        />
        <PriceField
          field="suggestedPrice"
          label="Cena sugerowana"
          value={basics.suggestedPrice}
          disabled={isFieldDisabled(props, "suggestedPrice")}
          hint={inherits ? "Podpowiedziana z modelu" : "Wpisze się do ceny POS"}
          error={
            basics.purchasePrice !== null &&
            basics.suggestedPrice !== null &&
            basics.suggestedPrice <= basics.purchasePrice
              ? "Musi być większa niż cena zakupu."
              : undefined
          }
          onChange={(suggestedPrice) => setBasics({ suggestedPrice })}
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="flex items-center gap-1 text-sm font-medium">
            Tabela rozmiarów
            {inherits && <Lock aria-hidden className="size-3.5" />}
          </span>
          <div data-field="sizingTableId">
            <SingleSearchBox
              clear="none"
              aria-label={`Tabela rozmiarów: ${selected?.name || "nie wybrano"}`}
              placeholder="Wybierz tabelę"
              disabled={isTableDisabled}
              options={tables.map((table) => ({
                value: table.id,
                label: table.name,
                detail: about(table),
              }))}
              value={basics.sizingTableId}
              onChange={(sizingTableId) => setBasics({ sizingTableId })}
              footer={{
                label: "Dodaj nową tabelę",
                onSelect: () => setEditing("new"),
              }}
            />
          </div>
          {inherits && (
            <p className="text-sm text-muted-foreground">Przejęta z modelu</p>
          )}
          {canFixTable && (
            <Button
              size="sm"
              variant="important"
              className="self-start"
              onClick={() => setEditing(selected.id)}
            >
              <Pencil aria-hidden /> Popraw tabelę
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xs border bg-card p-4">
        <div>
          <h2 className="font-medium">Dostępność</h2>
          <p className="text-sm text-muted-foreground">
            {basics.stockPerColor
              ? "Każdy kolor ma swoje liczby par."
              : colors.length > 1
                ? `Te same liczby par dla każdego z ${colors.length} kolorów, a nie suma wszystkich.`
                : "Liczba par każdego rozmiaru."}{" "}
            Gdy rozmiaru nie ma, wpisz 0.
          </p>
        </div>
        {sizes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Najpierw wybierz tabelę rozmiarów.
          </p>
        ) : (
          <>
            <StockTable
              sizes={sizes}
              rows={rows}
              isDisabled={(field) => isFieldDisabled(props, field)}
              onChange={setPairs}
            />
            {colors.length > 1 && !only && (
              <Button
                size="sm"
                variant="outline"
                className="self-start"
                onClick={basics.stockPerColor ? askJoin : split}
              >
                {basics.stockPerColor ? (
                  "Jedna tabela dla wszystkich kolorów"
                ) : (
                  <>
                    <Plus aria-hidden /> Rozdziel na kolory
                  </>
                )}
              </Button>
            )}
            <p className="text-sm">
              Razem {plural(total, ["para", "pary", "par"])}
              {!basics.stockPerColor &&
                colors.length > 1 &&
                ` (${colors.length} × ${pairsOf(colors[0])})`}
              . Na Allegro powstanie:{" "}
              <b>{plural(offers, ["oferta", "oferty", "ofert"])}</b>.
              {withoutText && ` Bez oferty: ${withoutText}.`}
            </p>
          </>
        )}
      </div>

      {editing && (
        <SizingTableDialog
          table={lists.sizingTables.find(({ id }) => id === editing)}
          tables={lists.sizingTables}
          onSaved={(sizingTableId) => {
            if (sizingTableId !== basics.sizingTableId)
              setBasics({ sizingTableId });
            // The correction is the table itself: the draft stays the same, but the offers have to get it.
            else if (only) change((current) => current);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}

      {isJoining && (
        <Dialog open onOpenChange={setIsJoining}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Z którego koloru wziąć liczby?</DialogTitle>
              <DialogDescription>
                Kolory mają różne stany. Wybrane liczby zastąpią pozostałe.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              {colors.map((color) => (
                <Button
                  key={color.id}
                  variant="outline"
                  onClick={() => join(color.stock ?? {})}
                >
                  {nameOf(color)}:{" "}
                  {sizes.map((size) => color.stock?.[size] ?? "–").join(", ")}
                </Button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
