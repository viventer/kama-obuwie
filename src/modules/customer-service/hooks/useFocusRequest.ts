"use client";

import { useCallback, useEffect, useState } from "react";

/** How many frames to wait for an element that the next render draws. */
const FRAMES = 10;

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
      if (element) {
        element.focus();
        return;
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
