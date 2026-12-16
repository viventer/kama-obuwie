"use client";

import { useId } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { SingleSearchBox } from "@/modules/catalog/components/form/SingleSearchSelect";
import {
  isShoeRootCategory,
  SHOE_ROOT_LABELS,
} from "@/modules/catalog/schemas";
import { isFieldDisabled } from "@/modules/drafts/stages";
import type { StageProps } from "../types";
import { valuesOf } from "./categoryValues";
import { leftovers, listValues } from "./leftovers";
import { useCategoryChange } from "./useCategoryChange";

/** The category, chosen by the person, and what a change of it did to the parameters. */
export default function CategoryCard(props: StageProps<"parameters">) {
  const { draft, lists, parameters, save, disabled, only } = props;
  const id = useId();
  const change = useCategoryChange(props);

  const options = lists.categories.flatMap(
    ({ id: categoryId, name, rootCategory }) =>
      isShoeRootCategory(rootCategory)
        ? [
            {
              value: categoryId,
              label: `${SHOE_ROOT_LABELS[rootCategory]}: ${name}`,
            },
          ]
        : [],
  );
  const previous = options.find(({ value }) => value === change.previousId);
  const stray = leftovers(props);
  const isLoaded =
    parameters?.categoryId === draft.categoryId && !!parameters?.parameters;
  // Removing is for the whole stage, a correction of one field does not open it.
  const isClosed = disabled || (only !== null && only !== "all");

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Kategoria</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div data-field="categoryId" className="lg:w-[calc(50%-1rem)]">
          <Label htmlFor={id} className="sr-only">
            Kategoria
          </Label>
          <SingleSearchBox
            id={id}
            value={draft.categoryId ?? ""}
            options={options}
            onChange={(value) => change.choose(value || undefined)}
            disabled={isFieldDisabled({ disabled, only }, "categoryId")}
            clearTitle="Wyczyść kategorię"
          />
        </div>
        {!draft.categoryId && (
          <p className="text-sm text-muted-foreground">
            Wybierz kategorię, żeby zobaczyć parametry.
          </p>
        )}

        {isLoaded && Object.keys(change.removed).length > 0 && (
          <Alert role="status" className="flex-wrap">
            <span className="grow">
              Ta kategoria nie ma tych parametrów, więc wpisane wartości
              usunięto: {listValues(change.removed)}.
            </span>
            {previous && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isFieldDisabled({ disabled, only }, "categoryId")}
                onClick={() => change.choose(previous.value)}
              >
                Wróć do kategorii {previous.label}
              </Button>
            )}
          </Alert>
        )}
        {Object.keys(stray).length > 0 && (
          <Alert role="status" className="flex-wrap">
            <span className="grow">
              Ta kategoria nie ma tych parametrów: {listValues(stray)}.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isClosed}
              onClick={() =>
                void save((current) => ({
                  ...current,
                  parameters: {
                    required: without(current.parameters.required, stray),
                    optional: without(current.parameters.optional, stray),
                  },
                }))
              }
            >
              Usuń te wartości
            </Button>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

const without = (
  values: ReturnType<typeof valuesOf>,
  removed: ReturnType<typeof valuesOf>,
) =>
  Object.fromEntries(
    Object.entries(values).filter(([name]) => !(name in removed)),
  );
