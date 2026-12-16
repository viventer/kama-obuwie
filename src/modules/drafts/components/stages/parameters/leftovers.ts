import { allegroParametersToSkip } from "@/modules/catalog/constants";
import type { StageProps } from "../types";
import { fitToCategory, type valuesOf } from "./categoryValues";

export const listValues = (values: ReturnType<typeof valuesOf>): string =>
  Object.entries(values)
    .map(
      ([name, value]) =>
        `${name}: ${Array.isArray(value) ? value.join(", ") : value}`,
    )
    .join("; ");

/** Values the chosen category does not have, e.g. left when the stage was closed before its parameters arrived. */
export function leftovers({
  draft,
  parameters,
}: StageProps<"parameters">): ReturnType<typeof valuesOf> {
  if (!parameters?.parameters || parameters.categoryId !== draft.categoryId)
    return {};
  const { removed } = fitToCategory(draft.parameters, parameters.parameters);
  // The offer fills these itself. A published model may still hold them.
  return Object.fromEntries(
    Object.entries(removed).filter(
      ([name]) => !allegroParametersToSkip.includes(name),
    ),
  );
}
