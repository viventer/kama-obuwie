"use client";

import { Input } from "@/components/admin/ui/input";
import type { DraftStock } from "@/modules/drafts/schemas";
import type { StageField } from "@/modules/drafts/stages";

export type StockRow = {
  /** A color id, or "shared" for one row of every color. */
  id: string;
  label: string;
  stock: DraftStock;
  /** A color of its own without any offer. */
  isEmpty: boolean;
};

/** Pairs by size. Arrows and Enter go from field to field. */
export default function StockTable({
  sizes,
  rows,
  isDisabled,
  onChange,
}: {
  sizes: string[];
  rows: StockRow[];
  isDisabled: (field: StageField) => boolean;
  onChange: (rowId: string, size: string, pairs: number | null) => void;
}) {
  const move = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const step = {
      ArrowRight: 1,
      Enter: 1,
      ArrowLeft: -1,
      ArrowDown: sizes.length,
      ArrowUp: -sizes.length,
    }[event.key];
    if (!step) return;
    const inputs = [
      ...(event.currentTarget.closest("table")?.querySelectorAll("input") ??
        []),
    ];
    const next = inputs[inputs.indexOf(event.currentTarget) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
    next.select();
  };

  return (
    <div className="overflow-x-auto">
      <table className="text-sm">
        <thead>
          <tr>
            <th className="pr-4 pb-1 text-left font-medium">Rozmiar</th>
            {sizes.map((size) => (
              <th key={size} className="px-1 pb-1 font-medium">
                {size}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th className="pr-4 text-left align-top font-normal">
                <span className="block leading-9">{row.label}</span>
                {row.isEmpty && (
                  <span className="block text-xs text-muted-foreground">
                    bez ofert
                  </span>
                )}
              </th>
              {sizes.map((size) => {
                const field = `stock:${row.id}:${size}` as const;
                const pairs = row.stock[size] ?? null;
                return (
                  <td key={size} className="px-1 align-top">
                    <Input
                      data-field={field}
                      className="w-14 text-center"
                      inputMode="numeric"
                      autoComplete="off"
                      aria-label={`${row.label}, rozmiar ${size}`}
                      value={pairs ?? ""}
                      disabled={isDisabled(field)}
                      onKeyDown={move}
                      onChange={(event) => {
                        const digits = event.target.value
                          .replace(/\D/g, "")
                          .slice(0, 3);
                        onChange(
                          row.id,
                          size,
                          digits === "" ? null : Number(digits),
                        );
                      }}
                    />
                    <span className="block h-4 text-center text-xs text-muted-foreground">
                      {pairs === 0 ? "bez oferty" : ""}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
