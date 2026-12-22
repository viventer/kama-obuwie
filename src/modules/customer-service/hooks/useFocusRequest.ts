"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * How many frames to wait for an element that the next render draws. An action refreshes the page, so the element may
 * come (or stop being disabled) a moment after the request: about half a second.
 */
const FRAMES = 30;

/**
 * "Fokus po akcjach" of mockup D: after an action the focus goes where the person works next. The element carries
 * `data-focus="name"`. The request waits for the render that draws it, so it may name something that does not exist yet.
 */
export function useFocusRequest(): (name: string) => void {
  const [request, setRequest] = useState<{ name: string; n: number } | null>(
    null,
  );
  useEffect(() => {
    if (!request) return;
    let frame = 0;
    let left = FRAMES;
    const attempt = () => {
      const element = document.querySelector<HTMLElement>(
        `[data-focus="${request.name}"]`,
      );
      // A disabled button takes no focus: wait until the render that enables it.
      if (element) {
        element.focus();
        if (document.activeElement === element) return;
      }
      if (--left > 0) frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, [request]);
  return useCallback(
    (name) => setRequest((previous) => ({ name, n: (previous?.n ?? 0) + 1 })),
    [],
  );
}
