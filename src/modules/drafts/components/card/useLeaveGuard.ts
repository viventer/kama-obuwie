import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Asks before a link of the panel leaves the page with something unsaved. "Wstecz" and closing the tab are not links:
 * the card handles them itself. `ask` calls `leave` when the person agrees.
 */
export function useLeaveGuard(
  isNeeded: () => boolean,
  ask: (leave: () => void) => void,
): void {
  const router = useRouter();
  const newest = useRef({ isNeeded, ask });
  newest.current = { isNeeded, ask };
  useEffect(() => {
    const guard = (event: MouseEvent) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (
        !link ||
        link.target === "_blank" ||
        link.origin !== window.location.origin ||
        !newest.current.isNeeded()
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      newest.current.ask(() =>
        router.push(`${link.pathname}${link.search}${link.hash}`),
      );
    };
    // Before the link of Next.js sees the click.
    window.addEventListener("click", guard, true);
    return () => window.removeEventListener("click", guard, true);
  }, [router]);
}
