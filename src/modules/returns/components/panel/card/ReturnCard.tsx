"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ReturnCard as ReturnCardData } from "@/modules/returns/schemas";
import { STORE_RETURN_STATUS_LABELS } from "@/modules/returns/status";
import { getCardView } from "./card-view";
import DecidePanel from "./DecidePanel";
import NewCodePanel from "./NewCodePanel";
import { Body, Foot, StatusPill } from "./parts";
import ReadOnlyPanel from "./ReadOnlyPanel";
import ResultPanel from "./ResultPanel";
import { useCardActions } from "./useCardActions";

/**
 * The button that opened the card, to give the focus back to it. It lives outside the component: "Następny do zrobienia"
 * mounts a new card while the old one goes away, and the new one must not forget where the employee came from.
 */
let opener: HTMLElement | null = null;

/**
 * F8 P2. The sheet over the list. The page renders it for `?return=<id>`; closing goes to the same address without it.
 * `nextId` is the next store return in "Do zrobienia", for "Następny do zrobienia". `card` is null when the return does
 * not exist.
 */
export default function ReturnCard({
  card,
  nextId,
}: {
  card: ReturnCardData | null;
  nextId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const actions = useCardActions(card?.return.id ?? "");
  const [open, setOpen] = useState(true);
  const content = useRef<HTMLDivElement>(null);

  // Only the address of the card changes: every other parameter of the list stays.
  const go = (returnId: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (returnId) params.set("return", returnId);
    else params.delete("return");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  };
  const close = () => {
    setOpen(false);
    go(null);
  };

  const now = new Date();
  const view = card ? getCardView(card, now) : null;

  const closing = (primary: boolean): ReactNode =>
    nextId ? (
      <Button
        variant={primary ? "important" : "ghost"}
        className={primary ? "h-11 text-base" : undefined}
        disabled={actions.pending !== null}
        onClick={() => go(nextId)}
      >
        Następny do zrobienia
      </Button>
    ) : (
      <Button
        variant={primary ? "default" : "ghost"}
        disabled={actions.pending !== null}
        onClick={close}
      >
        Zamknij
      </Button>
    );

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        // A payout may be on its way: the card stays until the answer comes.
        if (!next && actions.pending === null) close();
      }}
    >
      <SheetContent
        ref={content}
        className="w-full gap-0 p-0 outline-none sm:max-w-xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const active = document.activeElement;
          if (
            active instanceof HTMLElement &&
            active !== document.body &&
            !active.closest('[data-slot="sheet-content"]')
          ) {
            opener = active;
          }
          content.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // Another card is already open ("Następny do zrobienia"): it keeps the focus.
          if (document.querySelector('[data-slot="sheet-content"]')) return;
          if (opener?.isConnected) opener.focus({ preventScroll: true });
          opener = null;
        }}
      >
        {card && view ? (
          <>
            <SheetHeader className="gap-1 border-b py-3.5 pr-14 pl-5">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle className="text-lg">
                  Zwrot z zamówienia {card.return.orderNumber}
                </SheetTitle>
                <StatusPill
                  status={card.return.status}
                  label={STORE_RETURN_STATUS_LABELS[card.return.status]}
                />
              </div>
              <SheetDescription>
                {card.return.customer.name} · {card.return.customer.email}
                {card.return.customer.phoneNumber &&
                  ` · tel. ${card.return.customer.phoneNumber}`}
              </SheetDescription>
            </SheetHeader>
            {view.mode === "DECIDE" && (
              <DecidePanel
                card={card}
                view={view}
                actions={actions}
                now={now}
              />
            )}
            {view.mode === "NEW_CODE" && (
              <NewCodePanel
                card={card}
                view={view}
                actions={actions}
                now={now}
              />
            )}
            {view.mode === "RESULT" && (
              <ResultPanel
                card={card}
                view={view}
                actions={actions}
                now={now}
                closing={closing}
              />
            )}
            {(view.mode === "REJECTED" || view.mode === "CLOSED") && (
              <ReadOnlyPanel card={card} now={now} closing={closing} />
            )}
          </>
        ) : (
          <>
            <SheetHeader className="gap-1 border-b py-3.5 pr-14 pl-5">
              <SheetTitle className="text-lg">Nie znaleziono zwrotu</SheetTitle>
              <SheetDescription>
                Zwrot mógł zostać usunięty albo adres jest nieprawidłowy.
              </SheetDescription>
            </SheetHeader>
            <Body>
              <p className="text-sm text-muted-foreground">
                Wróć do listy i wybierz zwrot jeszcze raz.
              </p>
            </Body>
            <Foot>
              <Button onClick={close}>Zamknij</Button>
            </Foot>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
