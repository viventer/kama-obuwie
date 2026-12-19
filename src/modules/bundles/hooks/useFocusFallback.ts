import { useLayoutEffect, useRef } from "react";

/** For a button that disappears once it has worked: the focus goes to `fallbackId`, not to the top of the page. */
export function useFocusFallback(fallbackId: string) {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const button = ref.current;
    // Runs before the button leaves the document.
    return () => {
      if (document.activeElement === button) {
        document.getElementById(fallbackId)?.focus();
      }
    };
  }, [fallbackId]);
  return ref;
}
