"use client";

import { useId } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
import { isFieldDisabled } from "@/modules/drafts/stages";
import type { StageProps } from "../types";
import { valuesOf, withParameter } from "./categoryValues";
import ParameterControl from "./ParameterControl";
import PropertyRow, { PROPERTY_GRID } from "./PropertyRow";

/** The fields of the parameters that are not a question and not a proposal. */
export default function ParametersCard({
  draft,
  save,
  disabled,
  only,
  title,
  definitions,
  onTouch,
}: StageProps<"parameters"> & {
  title: "Parametry" | "Uzupełnione";
  definitions: AllegroProductParameter[];
  /** The person changes a field of this card. */
  onTouch?(name: string): void;
}) {
  const id = useId();
  const values = valuesOf(draft.parameters);
  if (definitions.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className={PROPERTY_GRID}>
        {definitions.map((parameter) => {
          const field = `parameter:${parameter.name}` as const;
          const controlId = `${id}-${parameter.id}`;
          return (
            <PropertyRow
              key={parameter.id}
              id={controlId}
              name={parameter.name}
              isOptional={!parameter.required}
              field={field}
            >
              <ParameterControl
                id={controlId}
                className="max-w-sm"
                parameter={parameter}
                value={values[parameter.name]}
                onChange={(value) => {
                  onTouch?.(parameter.name);
                  void save((current) => ({
                    ...current,
                    parameters: withParameter(
                      current.parameters,
                      parameter,
                      value,
                    ),
                  }));
                }}
                disabled={isFieldDisabled({ disabled, only }, field)}
              />
            </PropertyRow>
          );
        })}
      </CardContent>
    </Card>
  );
}
