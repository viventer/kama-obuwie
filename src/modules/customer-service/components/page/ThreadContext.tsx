import { ExternalLink, Package } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ThreadView } from "@/modules/customer-service/types";
import { money, pieces, shortDate, shortName, weekdayDate } from "./format";
import { FOCUS_RING } from "./styles";

const Heading = ({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) => (
  <h3 id={id} className="mb-1 text-sm font-medium">
    {children}
  </h3>
);

function OfferSection({
  thread,
  allegroBase,
}: {
  thread: ThreadView;
  allegroBase: string;
}) {
  const { offer, order } = thread;
  if (!offer) return null;
  const marked = new Set(
    (order?.items ?? []).map((item) => item.size).filter(Boolean),
  );
  return (
    <section aria-labelledby="context-offer">
      <Heading id="context-offer">Oferta</Heading>
      <div className="flex gap-2">
        {/* The picture of an offer is only a hint: a plain tag, so it needs no image domain in the configuration. */}
        {offer.imageUrl ? (
          // biome-ignore lint/performance/noImgElement: see above
          <img
            src={offer.imageUrl}
            alt=""
            className="size-14 shrink-0 rounded-xs border object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="size-14 shrink-0 rounded-xs border bg-foreground/10"
          />
        )}
        <div className="min-w-0">
          <p>{offer.name}</p>
          {offer.price !== null && (
            <p className="text-muted-foreground">{money(offer.price)}</p>
          )}
        </div>
      </div>
      <a
        href={`${allegroBase}/oferta/${offer.allegroId}`}
        target="_blank"
        rel="noreferrer"
        className={cn(
          "mt-1 inline-flex items-center gap-1 rounded-xs text-[0.8125rem] underline underline-offset-[3px]",
          FOCUS_RING,
        )}
      >
        allegro.pl/oferta/{offer.allegroId}
        <ExternalLink aria-hidden className="size-3.5" />
        <span className="sr-only"> (nowa karta)</span>
      </a>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-[0.8125rem]">
        {offer.brand && (
          <>
            <dt className="text-muted-foreground">Marka</dt>
            <dd>{offer.brand}</dd>
          </>
        )}
        {offer.producerCode && (
          <>
            <dt className="text-muted-foreground">Kod producenta</dt>
            <dd className="font-mono">{offer.producerCode}</dd>
          </>
        )}
        {offer.sku && (
          <>
            <dt className="text-muted-foreground">SKU</dt>
            <dd className="font-mono">{offer.sku}</dd>
          </>
        )}
      </dl>
      <ul
        aria-label="Rozmiary i stany"
        className="mt-2 flex list-none flex-wrap gap-1"
      >
        {offer.sizes.map(({ size, stock, insoleCm }) => (
          <li
            key={size}
            className={cn(
              "rounded-xs border px-1.5 py-0.5 text-center text-xs",
              stock === 0 && "text-muted-foreground opacity-70",
              marked.has(size) && "border-foreground bg-foreground/10",
            )}
          >
            <b className="block">{size}</b>
            {pieces(stock)}
            {insoleCm !== null && (
              <span className="block text-muted-foreground">
                {String(insoleCm).replace(".", ",")} cm
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function OrderSection({ thread }: { thread: ThreadView }) {
  const { order } = thread;
  if (!order)
    return thread.row.tab === "MESSAGES" ? (
      <section aria-labelledby="context-order">
        <Heading id="context-order">Zamówienie</Heading>
        <p className="text-muted-foreground">
          Brak: kupujący pyta przed zakupem.
        </p>
      </section>
    ) : null;
  return (
    <section aria-labelledby="context-order">
      <Heading id="context-order">
        Zamówienie {order.number} · {shortDate(order.orderedAt)}
      </Heading>
      <p className="mb-1 flex flex-col text-xs text-muted-foreground">
        <button type="button" disabled className="w-fit text-left underline">
          Otwórz zamówienie w panelu
        </button>
        Zadziała później, gdy panel dostanie stronę zamówienia.
      </p>
      <ul className="list-none space-y-1 text-[0.8125rem]">
        {order.items.map((item) => (
          <li key={`${item.name}-${item.size}`}>
            {shortName(item.name)}
            {item.size ? (
              <>
                , <b className="font-medium">{item.size}</b>
              </>
            ) : null}{" "}
            · {money(item.price)}
            <br />
            <span className="text-muted-foreground">{item.status}</span>
          </li>
        ))}
        <li>
          <Package aria-hidden className="mr-1 inline size-3.5" />
          {order.shipment ? (
            <>
              {order.shipment.carrier}: {order.shipment.status}
              {order.shipment.at ? ` ${shortDate(order.shipment.at)}` : ""}
              <br />
              <span className="font-mono text-xs">{order.shipment.number}</span>
            </>
          ) : (
            "bez wysyłki"
          )}
        </li>
      </ul>
      <p className="mt-2 font-medium">Zwroty wpłat w Allegro</p>
      {order.refunds === null ? (
        <p className="text-muted-foreground">
          Allegro nie odpowiedziało: nie wiemy, czy są zwroty.
        </p>
      ) : order.refunds.length === 0 ? (
        <p className="text-muted-foreground">brak zwrotów</p>
      ) : (
        <ul className="list-none space-y-1 text-[0.8125rem]">
          {order.refunds.map((refund) => (
            <li key={`${refund.day}-${refund.amount}-${refund.scope}`}>
              <b className="font-medium">{money(refund.amount)}</b> ·{" "}
              {weekdayDate(refund.day)}
              <br />
              <span className="text-muted-foreground">{refund.scope}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The offer, the order and the refunds of the thread: facts from our data and Allegro, no state of its own. */
export default function ThreadContext({
  thread,
  allegroBase,
}: {
  thread: ThreadView;
  allegroBase: string;
}) {
  return (
    <>
      <OfferSection thread={thread} allegroBase={allegroBase} />
      <OrderSection thread={thread} />
    </>
  );
}
