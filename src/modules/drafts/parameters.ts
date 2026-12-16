import type { ProductParameters } from "@/modules/catalog/schemas";
import type { DescriptionBasis } from "./schemas";

type Value = ProductParameters["required"][string];

export type ChangedParameter = { name: string; from: string; to: string };

/** A form keeps a cleared field as "" or []. */
export const hasValue = (value: Value | undefined): value is Value =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== "";

function textOf(value: Value | undefined): string {
  if (!hasValue(value)) return "brak";
  if (typeof value === "boolean") return value ? "tak" : "nie";
  // The order of a multiple choice says nothing.
  if (Array.isArray(value)) return value.map(String).sort().join(", ");
  return String(value).trim();
}

/**
 * Parameters changed since the description was written, with the old and the new value (K18). Going back to the old
 * value gives an empty list. A value moved between required and optional, as Allegro changes its list, is no change.
 * Until the first "Gotowe" a parameter filled in after the text is no change either: the text could not use it.
 */
export function changedParameters(
  basis: DescriptionBasis | undefined,
  current: ProductParameters,
): ChangedParameter[] {
  if (!basis) return [];
  const { confirmed } = basis;
  const before = { ...basis.optional, ...basis.required };
  const after = { ...current.optional, ...current.required };
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((name) => confirmed || hasValue(before[name]))
    .map((name) => ({
      name,
      from: textOf(before[name]),
      to: textOf(after[name]),
    }))
    .filter(({ from, to }) => from !== to);
}
