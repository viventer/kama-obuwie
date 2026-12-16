"use client";

import { LoaderCircle } from "lucide-react";
import { type RefObject, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { allegroParametersToSkip } from "@/modules/catalog/constants";
import { parametersSubjectKey } from "@/modules/drafts/parametersProposal";
import { inheritsModel } from "@/modules/drafts/stages";
import type { CategoryParameters } from "@/modules/drafts/types";
import type { StageProps } from "../types";
import { valuesOf } from "./categoryValues";
import { listValues } from "./leftovers";
import ParametersAi from "./ParametersAi";
import ParametersCard from "./ParametersCard";

/** The Allegro parameters of the chosen category, and what stands in their place while there are none. */
export default function ParameterCards(
  props: StageProps<"parameters"> & {
    afterSave: RefObject<(categoryId: string | undefined) => void>;
  },
) {
  const { afterSave, ...stage } = props;
  const { draft, parameters, disabled, only } = stage;

  if (!draft.categoryId) return null;
  if (parameters?.categoryId !== draft.categoryId)
    return (
      <p
        role="status"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        Pobieram parametry z Allegro…
      </p>
    );
  if (!parameters.parameters) return <SilentAllegro {...stage} />;

  const known = parameters.parameters.filter(
    ({ name }) => !allegroParametersToSkip.includes(name),
  );
  const definitions = [
    ...known.filter(({ required }) => required),
    ...known.filter(({ required }) => !required),
  ];
  // Not for parameters inherited from a model, a correction after a publication, or a model that was published.
  const usesAi =
    !inheritsModel(draft) &&
    only === null &&
    !(disabled && draft.publication !== undefined);
  if (!usesAi)
    return (
      <ParametersCard {...stage} title="Parametry" definitions={definitions} />
    );

  const subjectKey = parametersSubjectKey(draft.id, draft.categoryId);
  return (
    <ParametersAi
      // Another category starts from a clean state.
      key={subjectKey}
      {...stage}
      subjectKey={subjectKey}
      definitions={definitions}
      afterSave={afterSave}
    />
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
  const filled = valuesOf(draft.parameters);
  const isAsking = asked === parameters;

  return (
    <div className="flex flex-col gap-3">
      <Alert variant="destructive" role="alert" className="flex-wrap">
        <span className="grow">Nie udało się pobrać parametrów z Allegro.</span>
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
          {isAsking ? "Pobieram…" : "Spróbuj ponownie"}
        </Button>
      </Alert>
      {Object.keys(filled).length > 0 && (
        <p className="text-sm text-muted-foreground">
          Wpisane wartości zostają: {listValues(filled)}
        </p>
      )}
    </div>
  );
}
