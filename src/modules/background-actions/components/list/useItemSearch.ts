"use client";

import { useEffect, useState } from "react";
import { searchItems } from "@/modules/background-actions/actions";
import type { ActionItem } from "@/server/background-actions/types";
import { MIN_SEARCH } from "./filters";

type Result = {
  term: string;
  byAction: Record<string, ActionItem[]>;
  failed: boolean;
};

const DEBOUNCE_MS = 300;

/**
 * The items that match a phrase, in every action (the server reads them, succeeded ones too). Ask again when the phrase
 * changes or the actions change; the previous answer stays until the new one comes, so the list does not blink.
 */
export function useItemSearch(query: string, signature: string) {
  const term = query.trim();
  const [result, setResult] = useState<Result | null>(null);
  const active = term.length >= MIN_SEARCH;

  useEffect(() => {
    if (!active) {
      setResult(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const response = await searchItems({ query: term }).catch(() => null);
      if (cancelled) return;
      setResult({
        term,
        failed: !response?.ok,
        byAction: response?.ok
          ? Object.fromEntries(
              response.data.map(({ actionId, items }) => [actionId, items]),
            )
          : {},
      });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, term, signature]);

  return {
    matched: active ? result?.byAction : undefined,
    /** The phrase the answer is for, to lay the list out again when it arrives. */
    answeredFor: active ? (result?.term ?? "") : "",
    failed: active && Boolean(result?.failed),
  };
}
