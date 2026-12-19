import { ImageOff } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  CUSTOMER_REASON_LABELS,
  type ReturnCard,
} from "@/modules/returns/schemas";
import { getParcelMoves } from "./card-view";
import {
  codeLabel,
  dayLabel,
  daysLabel,
  momentLabel,
  moneyLabel,
} from "./format";

type Line = ReturnCard["lines"][number];

export function Thumb({ line }: { line: Pick<Line, "thumbnail" | "name"> }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xs bg-primary/25">
      {line.thumbnail ? (
        <Image
          src={line.thumbnail}
          alt=""
          width={40}
          height={40}
          className="size-full object-cover"
        />
      ) : (
        <ImageOff className="size-5" aria-hidden />
      )}
    </span>
  );
}

export const SizeTag = ({ size }: { size: string | null }) =>
  size ? (
    <span className="ml-1 rounded-xs bg-primary/25 px-1.5 py-0.5 text-xs">
      {size}
    </span>
  ) : null;

/** Reported, sent, delivered, paid back: what happened so far. */
export function Track({ card }: { card: ReturnCard }) {
  const { return: storeReturn } = card;
  const { sentAt, deliveredAt } = getParcelMoves(storeReturn);
  const steps = [
    { label: "Zgłoszony", at: storeReturn.createdAt },
    { label: "Nadany", at: sentAt },
    { label: "Dostarczony", at: deliveredAt },
    { label: "Wpłata zwrócona", at: storeReturn.refund?.refundedAt ?? null },
  ];
  return (
    <ol className="grid grid-flow-col auto-cols-fr gap-1 text-[0.8125rem] leading-5">
      {steps.map(({ label, at }) => (
        <li
          key={label}
          className={cn(
            "border-t-3 pt-2",
            at ? "border-success" : "border-border text-muted-foreground",
          )}
        >
          <b className="block font-medium">{label}</b>
          {at ? dayLabel(at) : "–"}
        </li>
      ))}
    </ol>
  );
}

/** The codes of every parcel and how late the report was. The customer may still use an older code. */
export function Parcels({ card, now }: { card: ReturnCard; now: Date }) {
  const { return: storeReturn, order, daysLate } = card;
  const late = Math.round(daysLate);
  const arrival = order.deliveredAt
    ? `zamówienie doręczone ${dayLabel(order.deliveredAt)}`
    : order.sentAt
      ? `zamówienie wysłane ${dayLabel(order.sentAt)}`
      : null;
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      {storeReturn.inpost.length === 0 ? (
        <p>
          Kod nadania: <b className="font-medium text-foreground">brak</b>
        </p>
      ) : (
        storeReturn.inpost.map((parcel) => (
          <p key={parcel.shipmentId}>
            Kod nadania{" "}
            <b className="font-mono font-medium text-foreground">
              {codeLabel(parcel.code)}
            </b>{" "}
            ·{" "}
            {parcel.deliveredAt
              ? `dotarła ${dayLabel(parcel.deliveredAt)}`
              : parcel.sentAt
                ? `nadana ${dayLabel(parcel.sentAt)}`
                : Date.parse(parcel.expiresAt) < now.getTime()
                  ? `wygasł ${dayLabel(parcel.expiresAt)}`
                  : `ważny do ${dayLabel(parcel.expiresAt)}`}
          </p>
        ))
      )}
      {storeReturn.inpost.length > 1 && <p>Śledzimy wszystkie paczki.</p>}
      {(arrival || late > 0) && (
        <p>
          {arrival}
          {late > 0 && (
            <>
              {arrival ? ", " : ""}
              <b className="font-medium text-foreground">
                zgłoszone {daysLabel(late)} po terminie
              </b>
            </>
          )}
        </p>
      )}
    </div>
  );
}

/** What the customer reported, with the reason, and the note. */
export function ReportedItems({ card }: { card: ReturnCard }) {
  const { items, description } = card.return;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">Zgłoszone buty</h3>
      <ul className="divide-y rounded-xs border">
        {items.map(({ lineItemId, quantity, reason }) => {
          const line = card.lines.find((l) => l.lineItemId === lineItemId);
          return (
            <li
              key={lineItemId}
              className="flex items-center gap-3 px-3 py-2.5"
            >
              {line && <Thumb line={line} />}
              <div className="min-w-0 grow">
                <div className="font-medium">
                  {line?.name ?? "Produkt"}
                  <SizeTag size={line?.size ?? null} />
                  {quantity > 1 && ` × ${quantity}`}
                </div>
                <div className="text-sm text-muted-foreground">
                  {CUSTOMER_REASON_LABELS[reason]}
                </div>
              </div>
              {line && <span>{moneyLabel(line.price * quantity)}</span>}
            </li>
          );
        })}
      </ul>
      {description && (
        <p className="text-sm">
          <span className="text-muted-foreground">Klient napisał:</span> „
          {description}”
        </p>
      )}
    </div>
  );
}

const WHO = { CUSTOMER: "Klient", SYSTEM: "System" } as const;

/** Who did what, newest first. */
export function History({ card }: { card: ReturnCard }) {
  const entries = [...card.return.history].reverse();
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">Historia</h3>
      <ul className="flex flex-col gap-1.5 text-sm">
        {entries.map(({ at, by, text }, index) => (
          <li key={`${at}-${index}`} className="flex gap-3">
            <time
              dateTime={at}
              className="w-32 shrink-0 text-muted-foreground tabular-nums"
            >
              {momentLabel(at)}
            </time>
            <span>
              {text}{" "}
              <span className="text-muted-foreground">
                ({by.kind === "USER" ? by.name : WHO[by.kind]})
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
