"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { allegroParametersToSkip } from "@/modules/catalog/constants";
import { isFieldDisabled } from "@/modules/drafts/stages";
import type { CategoryParameters } from "@/modules/drafts/types";
import type { StageProps } from "../types";
import { fitToCategory, valuesOf, withParameter } from "./categoryValues";
import ParameterControl from "./ParameterControl";
import PropertyRow from "./PropertyRow";

/** The parameters of the chosen category, and what stands in their place while there are none. */
export default function ParameterList(props: StageProps<"parameters">) {
  const { draft, parameters, save, disabled, only } = props;
  const id = useId();

  if (!draft.categoryId)
    return (
      <p className="text-sm text-muted-foreground">
        Wybierz kategorię, żeby zobaczyć parametry.
      </p>
    );
  if (parameters?.categoryId !== draft.categoryId)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Pobieram parametry z Allegro…
      </p>
    );
  if (!parameters.parameters) return <SilentAllegro {...props} />;

  const values = valuesOf(draft.parameters);
  const definitions = parameters.parameters.filter(
    ({ name }) => !allegroParametersToSkip.includes(name),
  );

  return (
    <div className="grid gap-x-8 lg:grid-cols-2">
      {[
        ...definitions.filter(({ required }) => required),
        ...definitions.filter(({ required }) => !required),
      ].map((parameter, index) => {
        const field = `parameter:${parameter.name}` as const;
        return (
          <PropertyRow
            key={parameter.id}
            id={`${id}-${index}`}
            name={parameter.name}
            isOptional={!parameter.required}
            field={field}
          >
            <ParameterControl
              id={`${id}-${index}`}
              parameter={parameter}
              value={values[parameter.name]}
              onChange={(value) =>
                void save((current) => ({
                  ...current,
                  parameters: withParameter(
                    current.parameters,
                    parameter,
                    value,
                  ),
                }))
              }
              disabled={isFieldDisabled({ disabled, only }, field)}
            />
          </PropertyRow>
        );
      })}
    </div>
  );
}

/** Allegro did not give the list. What is filled in stays and can be read. */
function SilentAllegro({
  draft,
  parameters,
  reloadParameters,
}: StageProps<"parameters">) {
  // The answer that was here when the person asked again. The next one is another object.
  const [asked, setAsked] = useState<CategoryParameters | null>(null);
  const filled = Object.entries(valuesOf(draft.parameters));
  const isAsking = asked === parameters;

  return (
    <div className="flex flex-col gap-3">
      <Alert variant="destructive" role="alert" className="flex-wrap">
        <span className="grow">
          Allegro nie odpowiada, więc nie ma listy parametrów. Wpisane wartości
          zostają.
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isAsking}
          onClick={() => {
            setAsked(parameters);
            reloadParameters();
          }}
        >
          {isAsking ? "Pobieram…" : "Ponów"}
        </Button>
      </Alert>
      {filled.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {listValues(Object.fromEntries(filled))}
        </p>
      )}
    </div>
  );
}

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
