"use client";

import { CircleAlert, CircleCheck, Download, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionSummary } from "@/server/background-actions/types";
import {
  actionHref,
  failedItems,
  ITEMS,
  pluralForm,
  resultLabel,
  succeededItems,
} from "./logic";

/** A success goes away by itself after this long, but not from under the cursor or the focus. */
const SUCCESS_VISIBLE_MS = 10_000;

function CompletionToast({
  toastId,
  action,
}: {
  toastId: string | number;
  action: ActionSummary;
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
      <p className="grow text-sm">
        <b className="font-medium">{action.title}</b>
        <br />
        {failed
          ? `udane ${succeeded} z ${action.total}, do załatwienia: ${failed}`
          : `gotowe, ${action.total} ${pluralForm(action.total, ITEMS)}`}
      </p>
      {failed ? (
        <Button asChild size="sm">
          <Link href={actionHref(action.id)} onClick={close}>
            Zobacz nieudane
          </Link>
        </Button>
      ) : action.result && succeeded > 0 ? (
        <Button asChild size="sm">
          <a href={action.result.href} onClick={close}>
            <Download />
            {resultLabel(action.result, succeeded)}
          </a>
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label="Zamknij komunikat"
        onClick={close}
      >
        <X />
      </Button>
    </div>
  );
}

/** The end of an action of mine. A failure stays until it is closed; messages of several actions stack. */
export function showCompletionToast(action: ActionSummary): void {
  toast.custom(
    (toastId) => <CompletionToast toastId={toastId} action={action} />,
    {
      id: `background-action-${action.id}`,
      duration: Number.POSITIVE_INFINITY,
    },
  );
}
