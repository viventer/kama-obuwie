"use client";

import { useRef } from "react";

/**
 * The focus of the windows of the page. None has a trigger element, so the place to return to is remembered when one
 * opens; `redirect` sends it elsewhere when that place is gone after the change. One window is open at a time.
 */
export function useWindowFocus(fallbackId: string) {
  const opener = useRef<HTMLElement | null>(null);
  const redirected = useRef<string | null>(null);
  return {
    remember() {
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      redirected.current = null;
    },
    redirect(id: string) {
      redirected.current = id;
    },
    onCloseAutoFocus(event: Event) {
      event.preventDefault();
      const back = opener.current;
      const target = redirected.current
        ? document.getElementById(redirected.current)
        : back?.isConnected && !back.matches(":disabled")
          ? back
          : null;
      (target ?? document.getElementById(fallbackId))?.focus({
        preventScroll: true,
      });
    },
  };
}
