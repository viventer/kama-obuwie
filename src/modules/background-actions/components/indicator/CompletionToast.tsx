"use client";

import { CircleAlert, CircleCheck, Download, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/admin/ui/button";
import {
  countLabel,
  ITEM_FORMS,
  resultButtonLabel,
} from "@/modules/background-actions/format";
import type { ActionSummary } from "@/server/background-actions/types";
import { actionHref, failedItems, succeededItems } from "./logic";

/** A success goes away by itself after this long, but not from under the cursor or the focus. */
const SUCCESS_VISIBLE_MS = 10_000;

type Forms = readonly [one: string, few: string, many: string];

function CompletionToast({
  toastId,
  action,
  noun,
}: {
  toastId: string | number;
  action: ActionSummary;
  noun: Forms;
}) {
  const failed = failedItems(action);
  const succeeded = succeededItems(action);
  const [held, setHeld] = useState(false);
  const left = useRef(SUCCESS_VISIBLE_MS);

  // The time counts only while nothing holds the message.
  useEffect(() => {
    if (failed || held) return;
    const startedAt = Date.now();
    const timer = setTimeout(() => toast.dismiss(toastId), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(0, left.current - (Date.now() - startedAt));
    };
  }, [failed, held, toastId]);

  const close = () => toast.dismiss(toastId);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the handlers only pause the timer, they do not act
    <div
      className="flex w-full items-center gap-3"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false);
      }}
    >
      {failed ? (
        <CircleAlert aria-hidden className="size-5 shrink-0 text-destructive" />
      ) : (
        <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
      )}
      <p className="min-w-0 grow text-sm">
        <b className="font-medium">{action.title}</b>
        <br />
        {failed
          ? `udane ${succeeded} z ${action.total}, do załatwienia: ${failed}`
          : `gotowe, ${countLabel(action.total, noun)}`}
      </p>
      {failed ? (
        <Button asChild className="shrink-0">
          <Link href={action.href ?? actionHref(action.id)} onClick={close}>
            Zobacz nieudane
          </Link>
        </Button>
      ) : action.result && succeeded > 0 ? (
        <Button asChild className="shrink-0">
          <a href={action.result.href} onClick={close}>
            <Download />
            {resultButtonLabel(action.result, succeeded)}
          </a>
        </Button>
      ) : action.href ? (
        <Button asChild className="shrink-0">
          <Link href={action.href} onClick={close}>
            Zobacz wynik
          </Link>
        </Button>
      ) : null}
      <Button
        size="icon-sm"
        className="size-8"
        aria-label="Zamknij komunikat"
        onClick={close}
      >
        <X />
      </Button>
    </div>
  );
}

/**
 * The end of an action of mine. A failure stays until it is closed; messages of several actions stack. `noun` is the
 * item noun of the action type ("3 zamówienia").
 */
export function showCompletionToast(
  action: ActionSummary,
  noun: Forms = ITEM_FORMS,
): void {
  toast.custom(
    (toastId) => (
      <CompletionToast toastId={toastId} action={action} noun={noun} />
    ),
    {
      id: `background-action-${action.id}`,
      duration: Number.POSITIVE_INFINITY,
      // The toaster is 356 px wide: too narrow for the title and two buttons (mockup D: 29rem, the title in one line).
      // Wider to the left, from the right edge where the toasts stand.
      style: { width: "29rem", maxWidth: "calc(100vw - 2rem)", left: "auto" },
    },
  );
}
