import type {
  AllegroProductParameter,
  ProductParameters,
} from "@/modules/catalog/schemas";
import { hasValue } from "@/modules/drafts/parameters";

export type ParameterValue = ProductParameters["required"][string];
export type ParameterValues = Record<string, ParameterValue>;
type Definition = Pick<AllegroProductParameter, "name" | "required">;

export const valuesOf = ({
  required,
  optional,
}: ProductParameters): ParameterValues => ({ ...optional, ...required });

/** The parameters with one value changed. An emptied one is not kept. */
export function withParameter(
  parameters: ProductParameters,
  { name, required }: Definition,
  value: ParameterValue | undefined,
): ProductParameters {
  const next = {
    required: { ...parameters.required },
    optional: { ...parameters.optional },
  };
  delete next.required[name];
  delete next.optional[name];
  if (hasValue(value)) next[required ? "required" : "optional"][name] = value;
  return next;
}

/**
 * The values as a category has them. `removed` holds what it lacks, with what an earlier choice of a category removed,
 * so going back brings the values back. A value typed since then wins over a removed one.
 */
export function fitToCategory(
  parameters: ProductParameters,
  definitions: Definition[],
  removed: ParameterValues = {},
): { parameters: ProductParameters; removed: ParameterValues } {
  const values = { ...removed, ...valuesOf(parameters) };
  const fitted: ProductParameters = { required: {}, optional: {} };
  const rest: ParameterValues = {};
  for (const [name, value] of Object.entries(values)) {
    if (!hasValue(value)) continue;
    const definition = definitions.find((other) => other.name === name);
    if (definition)
      fitted[definition.required ? "required" : "optional"][name] = value;
    else rest[name] = value;
  }
  return { parameters: fitted, removed: rest };
}
