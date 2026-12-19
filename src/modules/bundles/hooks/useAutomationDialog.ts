"use client";

import { useRef, useState } from "react";
import type { AutomationPreview, BundleAutomationView } from "../schemas";

/** What a window shows, fixed when it opens: the page may change while it is open. */
export type AutomationWindow =
  | { type: "enable"; nextNight: BundleAutomationView["nextNight"] }
  | { type: "run"; preview: AutomationPreview }
  | {
      type: "skipped";
      models: Array<{ name: string; reason: string }>;
      /** All the models left out: the list is cut. */
      total: number;
    }
  | { type: "missing" };

/**
 * The state of the one window of the automation. It has no trigger element, so it remembers where the focus was;
 * `fallbackId` takes it when that element is gone.
 */
export function useAutomationDialog() {
  const [content, setContent] = useState<AutomationWindow | null>(null);
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const fallback = useRef("");

  return {
    content,
    open,
    show(next: AutomationWindow, fallbackId: string) {
      const active = document.activeElement;
      opener.current =
        active instanceof HTMLElement && active !== document.body
          ? active
          : null;
      fallback.current = fallbackId;
      setContent(next);
      setOpen(true);
    },
    close: () => setOpen(false),
    restoreFocus(event: Event) {
      event.preventDefault();
      const target = opener.current?.isConnected
        ? opener.current
        : document.getElementById(fallback.current);
      target?.focus();
    },
  };
}
