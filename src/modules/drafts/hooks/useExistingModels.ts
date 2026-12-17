"use client";

import { useEffect, useState } from "react";
import { identityScope } from "../importRules";
import { type ExistingModel, modelKey } from "../modelKey";
import type { ProductDraftWithId } from "../schemas";
import type { DraftCardActions } from "../types";

/** The pause in typing before the card asks which models have the brand and the code. */
const LOOKUP_DELAY_MS = 500;

/**
 * Models with the brand and the code of the draft, for the suggestion to join in Dane podstawowe. Asked after a pause in
 * typing, and only while the brand and the code can change and the code is filled in. `models` is null while the
 * answer is on its way, when the question was not asked and when it failed (the server asks again at "Gotowe"); an answer
 * to an older key is never given. `key` is the key the models were asked for.
 */
export function useExistingModels(
  draft: Pick<
    ProductDraftWithId,
    | "brand"
    | "manufacturerCode"
    | "addsColorTo"
    | "waitsForDraft"
    | "publication"
  >,
  find: DraftCardActions["findExistingModels"],
): { key: string; models: ExistingModel[] } | null {
  const [found, setFound] = useState<{
    key: string;
    models: ExistingModel[];
  } | null>(null);
  const key =
    identityScope(draft) === "all"
      ? modelKey(draft.brand, draft.manufacturerCode)
      : null;
  const request = key
    ? JSON.stringify({
        brand: draft.brand.trim(),
        manufacturerCode: draft.manufacturerCode.trim(),
      })
    : null;

  useEffect(() => {
    if (!(request && key)) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      void find(JSON.parse(request))
        .catch(() => null)
        .then((result) => {
          if (isCurrent && result?.ok) setFound({ key, models: result.data });
        });
    }, LOOKUP_DELAY_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [request, key, find]);

  return key && found?.key === key ? found : null;
}
