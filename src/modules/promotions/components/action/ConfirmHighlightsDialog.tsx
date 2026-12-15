"use client";

import { ImageOff, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRunAction } from "@/hooks/useRunAction";
import { cn } from "@/lib/utils";
import { BAD } from "@/modules/background-actions/components/list/status";
import { enableHighlightsAction } from "@/modules/promotions/actions";
import type {
  ConfirmHighlightsDialogProps,
  SelectedOffer,
} from "@/modules/promotions/components/contract";
import { addDays } from "@/modules/promotions/rules/dates";
import { scoreOffer } from "@/modules/promotions/rules/score";
import {
  HIGHLIGHT_COST_GROSZE,
  HIGHLIGHT_DAYS,
} from "@/modules/promotions/schemas";
import { offerCount, offerName, pln, polishDate } from "./format";
import { STATUS_ID } from "./highlight-actions";

/** One line of the window, computed once when the window opens: the list does not change under the cursor. */
type Row = {
  offerId: string;
  selected: SelectedOffer;
  name: string;
  /** "Nie spełnia warunków: …" or why a new colour waits for the season. Null: nothing to warn about. */
  warning: string | null;
  score: number | null;
};

type Session = {
  /** Tells one opening of the window from the next. */
  openId: string;
  /** `crypto.randomUUID()`, one per opening and per composition of the offers: a repeated send is one action. */
  actionId: string;
  /** The offers of the last send, so a changed composition gets a new `actionId`. */
  sentKey: string | null;
  rows: Row[];
  removed: ReadonlySet<string>;
};

function toRow(selected: SelectedOffer, date: string): Row {
  const { colour, offer } = selected;
  const score = scoreOffer(colour, offer.size, date);
  const warning = score?.unmet.length
    ? `Nie spełnia warunków: ${score.unmet.join(", ")}`
    : score?.waiting?.reason === "season"
      ? score.waiting.text
      : null;
  return {
    offerId: offer.offerId,
    selected,
    name: offerName(colour, offer),
    warning,
    score: score?.score ?? null,
  };
}

function openSession(selected: SelectedOffer[], date: string): Session {
  const rows = selected.map((offer) => toRow(offer, date));
  return {
    openId: crypto.randomUUID(),
    actionId: crypto.randomUUID(),
    sentKey: null,
    // Offers with a warning first, otherwise in the order of the list.
    rows: [
      ...rows.filter((row) => row.warning),
      ...rows.filter((row) => !row.warning),
    ],
    removed: new Set(),
  };
}

const HEADERS: Array<{ title: string; numeric: boolean }> = [
  { title: "Rozmiar", numeric: true },
  { title: "Zamówienia", numeric: true },
  { title: "Pary", numeric: true },
  { title: "Wizyty", numeric: true },
  { title: "Ulubione", numeric: true },
  { title: "Ocena", numeric: true },
];

/** The cost, the chosen offers with "Usuń", and the button that starts the background action. */
export default function ConfirmHighlightsDialog({
  open,
  onOpenChange,
  selected,
  date,
  onRemoved,
  onStarted,
}: ConfirmHighlightsDialogProps) {
  const run = useRunAction();
  const [session, setSession] = useState<Session | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  // A second click in the same moment: the state above is not updated yet.
  const inFlight = useRef(false);
  const reported = useRef<string | null>(null);
  const startedHere = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  // The window has no trigger element, so Radix does not return the focus: it goes back to where it was.
  const opener = useRef<HTMLElement | null>(null);

  // The list is the state at the moment of opening (the page may change the selection while the window is open).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSession(openSession(selected, date));
      setFailed(false);
      startedHere.current = false;
    }
  }

  if (!session) return null;

  const remaining = session.rows.filter(
    (row) => !session.removed.has(row.offerId),
  );
  const cost = remaining.length * HIGHLIGHT_COST_GROSZE;
  const withWarning = remaining.filter((row) => row.warning).length;
  const endsOn = polishDate(addDays(date, HIGHLIGHT_DAYS));

  const toggle = (offerId: string) => {
    const removed = new Set(session.removed);
    if (!removed.delete(offerId)) removed.add(offerId);
    setSession({ ...session, removed });
    setFailed(false);
  };

  /** Every way out of the window ends here: the removed offers are told once, they are no longer chosen. */
  const close = () => {
    if (reported.current !== session.openId) {
      reported.current = session.openId;
      if (session.removed.size) onRemoved([...session.removed]);
    }
    onOpenChange(false);
  };

  const send = async () => {
    if (inFlight.current || remaining.length === 0) return;
    inFlight.current = true;
    setSending(true);
    setFailed(false);
    const offerIds = remaining.map((row) => row.offerId);
    const key = [...offerIds].sort().join(",");
    // The same offers after a failure keep the id, so a lost answer never becomes a second action.
    const actionId =
      session.sentKey === null || session.sentKey === key
        ? session.actionId
        : crypto.randomUUID();
    setSession({ ...session, actionId, sentKey: key });
    const result = await run(
      enableHighlightsAction({ id: actionId, offerIds }),
      "Nie udało się włączyć wyróżnień",
    );
    inFlight.current = false;
    setSending(false);
    if (!result) {
      setFailed(true);
      return;
    }
    startedHere.current = true;
    onStarted(offerIds);
    close();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !sending) close();
      }}
    >
      <DialogContent
        ref={content}
        className="max-h-[calc(100svh-4rem)]! gap-3 md:max-w-4xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          opener.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
          content.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // The button that opened the window is disabled once the offers are sent or all removed: the focus goes to the
          // actions.
          const target =
            startedHere.current || opener.current?.matches(":disabled")
              ? document.getElementById(STATUS_ID)
              : opener.current;
          target?.focus({ preventScroll: true });
          // Sent from deep in the list: the block of the action is at the top of the page and must be seen.
          if (startedHere.current) window.scrollTo({ top: 0 });
        }}
        onEscapeKeyDown={(event) => sending && event.preventDefault()}
        onInteractOutside={(event) => sending && event.preventDefault()}
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="leading-6">
            Włączyć wyróżnienia? {offerCount(remaining.length)}, {pln(cost)}
          </DialogTitle>
        </DialogHeader>
        <DialogDescription asChild>
          <dl className="m-0 grid grid-cols-[1fr_1.7fr_1.3fr] gap-4 bg-card px-4 py-3.5 text-sm text-foreground!">
            <div>
              <dt className="text-[0.8125rem]">Koszt</dt>
              <dd className="m-0">
                <b className="font-medium">{pln(cost)}</b>, po{" "}
                {pln(HIGHLIGHT_COST_GROSZE)} za ofertę
              </dd>
            </div>
            <div>
              <dt className="text-[0.8125rem]">Dodatkowa prowizja</dt>
              <dd className="m-0">
                <b className="font-medium">0,75 prowizji podstawowej</b> od
                sprzedaży wyróżnionej oferty
              </dd>
            </div>
            <div>
              <dt className="text-[0.8125rem]">Koniec po 10 dniach</dt>
              <dd className="m-0">
                <b className="font-medium">{endsOn}</b>, bez odnowienia
              </dd>
            </div>
          </dl>
        </DialogDescription>
        {withWarning > 0 && (
          <Alert role="status">
            <TriangleAlert aria-hidden />
            <div>
              <b className="font-medium">
                Oferty z ostrzeżeniem: {withWarning}.
              </b>{" "}
              Są na początku listy.
            </div>
          </Alert>
        )}
        <section
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region has to be reachable with the keyboard
          tabIndex={0}
          aria-label="Oferty do włączenia"
          className="min-h-32 flex-1 overflow-y-auto border focus-visible:outline-2 focus-visible:outline-ring"
        >
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 z-1 bg-background shadow-[0_1px_0_var(--border)]">
              <tr className="text-left text-[0.8125rem]">
                <th scope="col" className="w-12 p-2 font-normal">
                  <span className="sr-only">Zdjęcie</span>
                </th>
                <th scope="col" className="p-2 font-normal">
                  Oferta
                </th>
                {HEADERS.map(({ title, numeric }) => (
                  <th
                    key={title}
                    scope="col"
                    className={cn(
                      "w-20 p-2 font-normal",
                      numeric && "text-right",
                    )}
                  >
                    {title}
                  </th>
                ))}
                <th scope="col" className="w-28 p-2">
                  <span className="sr-only">Usuwanie z wyboru</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {session.rows.map((row) => {
                const removed = session.removed.has(row.offerId);
                const { colour, offer } = row.selected;
                const dim = removed && "line-through opacity-50";
                return (
                  <tr key={row.offerId} className="border-t align-middle">
                    <td className={cn("px-2 py-1.5", dim)}>
                      {colour.imageUrl ? (
                        // biome-ignore lint/performance/noImgElement: a small thumbnail from the product's own storage
                        <img
                          src={colour.imageUrl}
                          alt=""
                          className="h-7 w-8 rounded-xs bg-white object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-8 items-center justify-center rounded-xs bg-card text-muted-foreground">
                          <ImageOff aria-hidden className="size-4" />
                        </div>
                      )}
                    </td>
                    <td className={cn("px-2 py-1.5", dim)}>
                      {colour.model}, {colour.colour}
                      {row.warning && (
                        <div className="mt-0.5 flex gap-1.5 text-[0.8125rem] leading-[1.125rem]">
                          <TriangleAlert
                            className="mt-0.5 size-3.5 shrink-0 text-accent"
                            aria-hidden
                          />
                          <span>{row.warning}</span>
                        </div>
                      )}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right font-bold", dim)}>
                      {offer.size}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right font-bold", dim)}>
                      {offer.orders}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right", dim)}>
                      {offer.pairs}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right", dim)}>
                      {offer.visits}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right", dim)}>
                      {offer.watchers}
                    </td>
                    <td
                      className={cn(
                        "px-2 py-1.5 text-right text-muted-foreground",
                        dim,
                      )}
                    >
                      {row.score ?? "–"}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={sending}
                        aria-label={`${removed ? "Przywróć" : "Usuń z wyboru"}: ${row.name}`}
                        onClick={() => toggle(row.offerId)}
                      >
                        {removed ? (
                          "Przywróć"
                        ) : (
                          <>
                            <X aria-hidden />
                            Usuń
                          </>
                        )}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        {failed && (
          <p role="alert" className={cn("text-sm", BAD)}>
            Nie udało się włączyć wyróżnień. Wybór został w oknie, możesz
            spróbować ponownie.
          </p>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={sending}
            onClick={close}
          >
            Wróć do listy
          </Button>
          <Button
            type="button"
            variant="important"
            disabled={remaining.length === 0 || sending}
            aria-busy={sending}
            onClick={send}
          >
            {sending && (
              <LoaderCircle
                className="animate-spin motion-reduce:animate-none"
                aria-hidden
              />
            )}
            Włącz za {pln(cost)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
