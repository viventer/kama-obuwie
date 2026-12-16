import { useEffect, useState } from "react";
import type { QuantityDiscountsTableView } from "@/modules/quantity-discounts/schemas";

type Loaded = {
  /** The read that gave `view`, to tell whether a newer one is on its way. */
  read: Promise<QuantityDiscountsTableView>;
  view: QuantityDiscountsTableView;
};

/** The rows stay where the first read put them; a category that appeared later goes to the end. */
function keepOrder(
  previous: QuantityDiscountsTableView | undefined,
  next: QuantityDiscountsTableView,
): QuantityDiscountsTableView {
  if (!previous || "error" in previous || "error" in next) return next;
  const places = new Map(
    previous.categories.map(({ plan }, index) => [plan.categoryId, index]),
  );
  const placeOf = ({ plan }: (typeof next.categories)[number]) =>
    places.get(plan.categoryId) ?? places.size;
  return {
    ...next,
    categories: [...next.categories].sort((a, b) => placeOf(a) - placeOf(b)),
  };
}

/**
 * The last table that came from the server. A new read (after a click) keeps the old table on the screen until it is
 * done, so `use()` with Suspense is not used. `read` is null while a run works: the table is then forgotten, and the
 * next one gets a new order. `onRead` has to be stable.
 */
export function useTable(
  read: Promise<QuantityDiscountsTableView> | null,
  onRead: () => void,
) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  if (read === null && loaded !== null) setLoaded(null);

  useEffect(() => {
    if (!read) return;
    let latest = true;
    const accept = (view: QuantityDiscountsTableView) => {
      if (!latest) return;
      setLoaded((previous) => ({
        read,
        view: keepOrder(previous?.view, view),
      }));
      onRead();
    };
    // Not `.catch()`: a promise from a server component has only `then`, which returns nothing.
    read.then(accept, () => accept({ error: "Wystąpił nieoczekiwany błąd." }));
    return () => {
      latest = false;
    };
  }, [read, onRead]);

  return { loaded, forget: () => setLoaded(null) };
}
