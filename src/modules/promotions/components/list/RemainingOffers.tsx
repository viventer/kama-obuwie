import { useEffect, useRef, useState } from "react";
import { type RowContext, SortableTable } from "./ColourTable";
import type { ColourModel, Sort, SortField } from "./model";

/** Colours drawn at once; the next batch is added when the end of the list scrolls near. */
export const BATCH = 50;

/**
 * "Pozostałe oferty". The filter, the sort and the counters work on every colour; only the rows drawn are limited.
 * `resetKey` changes with the filter and the sort: the list then starts from the first batch again. It is not a React
 * key, because the sort buttons live inside and must keep the focus.
 */
export default function RemainingOffers({
  models,
  resetKey,
  sort,
  onSort,
  context,
}: {
  models: ColourModel[];
  resetKey: string;
  sort: Sort;
  onSort: (field: SortField) => void;
  context: RowContext;
}) {
  const [count, setCount] = useState(BATCH);
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setCount(BATCH);
  }
  const end = useRef<HTMLDivElement>(null);
  const more = count < models.length;

  useEffect(() => {
    const node = end.current;
    if (!more || !node) return;
    // Observing again after each batch: a short batch can leave the end in view, and no event would follow.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setCount((n) => n + BATCH);
      },
      { rootMargin: "800px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [more, count]);

  return (
    <>
      <SortableTable
        label="Pozostałe oferty"
        models={models.slice(0, count)}
        sort={sort}
        onSort={onSort}
        context={context}
      />
      {more && <div ref={end} aria-hidden="true" className="h-px" />}
    </>
  );
}
