import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { getPolandDateString } from "@/lib/datetime";
import type {
  CustomerOrder,
  CustomerReportedItem,
} from "@/modules/returns/schemas";
import { ContactHelp, MailLink } from "./Contact";
import { formatDay, pairs } from "./format";
import { ReportedText, reportedText, sizeLabel, Thumb } from "./parts";

const ORDERS_ADDRESS = "/info/returns/form/orders";

/** Every report of the order, one per text: two lines reported together say the same. */
function reportsOf(order: CustomerOrder): CustomerReportedItem[] {
  const seen = new Set<string>();
  return order.items
    .flatMap(({ reported }) => reported)
    .filter((entry) => {
      const key = JSON.stringify(reportedText(entry));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

type Heading = { title: string; lead: string | null };

/** What the page says above the cards. One order that cannot be returned gets its own reason as the title. */
function getHeading(orders: CustomerOrder[]): Heading {
  if (orders.some(({ refusal }) => !refusal)) {
    return {
      title: "Z którego zamówienia zwracasz?",
      lead: "Jedno zamówienie to jeden kod i jedna paczka.",
    };
  }
  const [only] = orders;
  if (!only) {
    return { title: "Nie znaleźliśmy zamówień do zwrotu", lead: null };
  }
  if (orders.length > 1) {
    return {
      title: "Nie masz teraz zamówień do zwrotu",
      lead: "Powód jest przy każdym zamówieniu.",
    };
  }
  switch (only.refusal) {
    case "NOT_SENT":
      return { title: "Tego zamówienia jeszcze nie można zwrócić", lead: null };
    case "CANCELLED":
      return { title: "To zamówienie zostało anulowane", lead: null };
    case "TOO_LATE":
      return {
        title: "Nie udało się utworzyć zwrotu",
        lead: "Napisz do nas, a sprawdzimy, jak możemy pomóc.",
      };
    default: {
      const states = new Set(reportsOf(only).map(({ state }) => state));
      const [state] = [...states];
      if (states.size !== 1 || !state) {
        return { title: "Wszystkie buty są już zgłoszone", lead: null };
      }
      return {
        CODE: {
          title: "Zwrot jest już zgłoszony",
          lead: "Wystarczy nadać paczkę z kodem.",
        },
        NO_CODE: { title: "Zwrot jest już zgłoszony", lead: null },
        IN_PROGRESS: {
          title: "Zwrot jest już zgłoszony",
          lead: "Zajmujemy się nim, a gdy skończymy, wyślemy Ci e-mail.",
        },
        EXPIRED: {
          title: "Kod nadania wygasł",
          lead: "Zgłoszenia nie można powtórzyć na stronie, ale możesz do nas napisać.",
        },
        REFUNDED: { title: "To zamówienie jest już zwrócone", lead: null },
        REJECTED: { title: "Ten zwrot został odrzucony", lead: null },
      }[state];
    }
  }
}

/** The line under the products of a card. A return that can be made says until when, the others why they cannot. */
function OrderNote({ order, today }: { order: CustomerOrder; today: string }) {
  switch (order.refusal) {
    case null:
      // Past the 30 days the customer is not reminded of the date, and nothing is said about the days after it.
      return order.returnUntil && order.returnUntil >= today ? (
        <>
          Zwrot do <b>{formatDay(order.returnUntil)}</b>
        </>
      ) : null;
    case "NOT_SENT":
      return (
        <>
          Zwrot zgłosisz po odebraniu paczki. Nie chcesz już tych butów? Napisz:{" "}
          <MailLink />
        </>
      );
    case "CANCELLED":
      return (
        <>
          To zamówienie zostało anulowane, więc nie ma czego zwracać. Masz
          pytanie? Napisz: <MailLink />
        </>
      );
    case "TOO_LATE":
      return (
        <>
          Tego zamówienia nie zwrócisz już na stronie. Napisz do nas:{" "}
          <MailLink />
        </>
      );
    case "ALL_REPORTED":
      return (
        <>
          {reportsOf(order).map((entry) => (
            <span key={`${entry.returnId}-${entry.state}`} className="block">
              <ReportedText entry={entry} />
            </span>
          ))}
        </>
      );
  }
}

function OrderCard({ order, today }: { order: CustomerOrder; today: string }) {
  const open = order.refusal === null;
  const withCode =
    order.refusal === "ALL_REPORTED" &&
    order.items
      .flatMap(({ reported }) => reported)
      .find(({ state }) => state === "CODE");
  const inside = (
    <>
      <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <span>
          Zamówienie <b>{order.number}</b>
        </span>
        <span className="text-muted-foreground">
          {order.refusal === "NOT_SENT"
            ? "jeszcze niewysłane"
            : order.deliveredAt
              ? `odebrane ${formatDay(order.deliveredAt)}`
              : ""}
        </span>
      </span>
      <span className="grid gap-2">
        {order.items.map((item) => (
          <span key={item.lineItemId} className="flex items-center gap-3">
            <Thumb
              src={item.thumbnail}
              className={open ? "size-12" : "size-12 opacity-60"}
            />
            <span className="grow">
              <span className="block font-medium">{item.name}</span>
              <span className="text-sm text-muted-foreground">
                {sizeLabel(item.size)}
                {item.ordered > 1 ? `, ${pairs(item.ordered)}` : ""}
              </span>
            </span>
          </span>
        ))}
      </span>
      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t pt-3">
        <span className="text-sm">
          <OrderNote order={order} today={today} />
        </span>
        {open && (
          <span className="inline-flex items-center gap-1 rounded-xs bg-primary px-3 py-2 text-[0.9375rem] font-medium text-white">
            Wybierz <ChevronRightIcon aria-hidden className="size-4" />
          </span>
        )}
      </span>
    </>
  );
  const box =
    "grid w-full gap-3 rounded-xs border bg-card p-4 text-left text-card-foreground";
  return open ? (
    <Link
      href={`${ORDERS_ADDRESS}/${order.id}`}
      prefetch={false}
      className={`${box} outline-none transition-colors hover:border-brand focus-visible:ring-[3px] focus-visible:ring-ring/50`}
    >
      {inside}
    </Link>
  ) : (
    <div className={`${box} bg-transparent`}>
      {inside}
      {withCode && (
        <Link
          href={`/info/returns/form/done/${withCode.returnId}`}
          prefetch={false}
          className="justify-self-start rounded-xs bg-primary px-4 py-2.5 text-sm font-medium text-white outline-none hover:bg-primary/75 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          Pokaż kod
        </Link>
      )}
    </div>
  );
}

/**
 * F8 K1. "Wybór zamówienia" and every reason why an order cannot be chosen (`refusal`, `reported`). The orders that can
 * be returned come first. Texts about the 60 days are not here on purpose: the customer is told about 30 days only.
 */
export default function OrderChoice({ orders }: { orders: CustomerOrder[] }) {
  const { title, lead } = getHeading(orders);
  const today = getPolandDateString();
  const sorted = [...orders].sort(
    (a, b) => Number(a.refusal !== null) - Number(b.refusal !== null),
  );
  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl leading-8 font-medium">{title}</h1>
        {lead && <p>{lead}</p>}
      </div>
      {sorted.length > 0 && (
        <div className="grid gap-4">
          {sorted.map((order) => (
            <OrderCard key={order.id} order={order} today={today} />
          ))}
        </div>
      )}
      {orders.length === 0 && (
        <p>Jeśli to pomyłka, sprawdź, czy to adres podany przy zakupie.</p>
      )}
      <ContactHelp lead="Masz pytanie?" />
    </div>
  );
}
