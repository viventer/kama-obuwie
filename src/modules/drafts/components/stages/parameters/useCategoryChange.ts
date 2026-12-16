import { useEffect, useEffectEvent, useState } from "react";
import type { StageProps } from "../types";
import { fitToCategory, type ParameterValues } from "./categoryValues";

type Change = {
  /** The category before the last choice. */
  from: string | undefined;
  removed: ParameterValues;
  /** The values already fit the chosen category. */
  isFitted: boolean;
};

/**
 * A choice of a category by the person. The values stay until its parameters arrive. Then the ones it lacks leave the
 * draft, and stay here to be shown and brought back.
 */
export function useCategoryChange({
  draft,
  parameters,
  save,
}: StageProps<"parameters">) {
  const [change, setChange] = useState<Change | null>(null);

  const fitValues = useEffectEvent(() => {
    if (!change || change.isFitted || !parameters?.parameters) return;
    if (parameters.categoryId !== draft.categoryId) return;
    const fitted = fitToCategory(
      draft.parameters,
      parameters.parameters,
      change.removed,
    );
    setChange({ ...change, removed: fitted.removed, isFitted: true });
    void save((current) => ({ ...current, parameters: fitted.parameters }));
  });
  useEffect(() => {
    if (parameters && draft.categoryId) fitValues();
  }, [parameters, draft.categoryId]);

  return {
    choose(categoryId: string | undefined) {
      if (categoryId === draft.categoryId) return;
      setChange({
        // Several choices before the list arrives, or clearing first, keep the category the values come from.
        from:
          change && !change.isFitted
            ? change.from
            : (draft.categoryId ?? change?.from),
        removed: change?.removed ?? {},
        isFitted: false,
      });
      void save((current) => ({ ...current, categoryId }));
    },
    /** What the chosen category lacks and the person had filled in. */
    removed: change?.isFitted ? change.removed : {},
    previousId: change?.from,
  };
}
