import Link from "next/link";
import type { ReactNode } from "react";
import type { CustomerReturn } from "@/modules/returns/schemas";
import { ContactHelp, MailLink, TEXT_LINK } from "./Contact";
import CopyCode from "./CopyCode";
import { formatDay, groupCode, pairs, zloty } from "./format";
import { Notice } from "./Notice";

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="grid gap-4">
      {items.map((step, index) => (
        <li key={index} className="flex gap-3">
          <span
            aria-hidden
            className="grid size-7 shrink-0 place-items-center rounded-xs bg-primary font-bold text-white"
          >
            {index + 1}
          </span>
          <p>{step}</p>
        </li>
      ))}
    </ol>
  );
}

const TITLES = {
  CODE: "Zwrot zgłoszony",
  NO_CODE: "Zwrot zgłoszony",
  EXPIRED: "Kod nadania wygasł",
  IN_PROGRESS: "Zwrot jest w trakcie",
  REFUNDED: "Pieniądze zostały zwrócone",
  REJECTED: "Ten zwrot został odrzucony",
} as const;

/** The code as it looks on a parcel: big digits on brown paper. */
function ParcelCode({ code, until }: { code: string; until: string | null }) {
  return (
    <div className="relative grid justify-items-center gap-1 overflow-hidden rounded-xs bg-[#c79d6c] px-4 pt-8 pb-6 text-center font-medium text-[#2b1d10] before:absolute before:inset-y-0 before:left-1/2 before:w-13 before:-translate-x-1/2 before:bg-[#ddbb90]/75">
      <p className="relative">Napisz ten kod na paczce</p>
      <p className="relative rounded-[2px] bg-[#fffdf8] px-3 py-0.5 font-mono text-[clamp(2rem,11vw,3.25rem)] leading-tight font-bold tracking-wider whitespace-nowrap">
        <span className="sr-only">Kod nadania: </span>
        {groupCode(code)}
      </p>
      {until && <p className="relative">Nadaj do {formatDay(until)}</p>}
    </div>
  );
}

function Body({ customerReturn }: { customerReturn: CustomerReturn }) {
  const { state, code, codeExpiresAt } = customerReturn;
  switch (state) {
    case "CODE":
      return (
        <>
          <div className="grid gap-2">
            {code && <ParcelCode code={code} until={codeExpiresAt} />}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              {code && <CopyCode code={code.replace(/\s/g, "")} />}
              <span className="text-sm text-muted-foreground">
                Kod jest też w Twojej skrzynce e-mail.
              </span>
            </div>
          </div>
          <Steps
            items={[
              "Zapakuj buty i zaklej paczkę.",
              "Napisz kod dużymi cyframi w widocznym miejscu. Nic nie trzeba drukować.",
              "Nadaj paczkę w dowolnym automacie Paczkomat® InPost. Nic nie płacisz.",
            ]}
          />
          <p>
            Gdy paczka do nas dotrze, zwykle w ciągu 24 godzin oddamy pieniądze
            i wyślemy Ci e-mail.
          </p>
        </>
      );
    case "NO_CODE":
      return (
        <>
          <Notice tone="warn" title="Kod nadania wyślemy e-mailem">
            <p>
              InPost teraz nie odpowiada. Twój zwrot jest zapisany, nie zgłaszaj
              go drugi raz.
            </p>
          </Notice>
          <Steps
            items={[
              "Poczekaj na e-mail z kodem nadania.",
              "Napisz kod na paczce.",
              "Nadaj paczkę w dowolnym automacie Paczkomat® InPost. Masz na to 14 dni od otrzymania kodu.",
            ]}
          />
        </>
      );
    case "EXPIRED":
      return (
        <Notice tone="warn" title="Ten kod już nie działa">
          <p>
            {codeExpiresAt ? `Był ważny do ${formatDay(codeExpiresAt)}. ` : ""}
            Zgłoszenia nie można powtórzyć na stronie, ale możesz do nas
            napisać: <MailLink />
          </p>
        </Notice>
      );
    case "IN_PROGRESS":
      return (
        <p>
          Nic więcej nie musisz robić. Zajmujemy się Twoim zwrotem, a gdy
          skończymy, wyślemy Ci e-mail.
        </p>
      );
    case "REFUNDED":
      return (
        <p>
          Pieniądze za ten zwrot już oddaliśmy. Szczegóły znajdziesz w
          wiadomości e-mail.
        </p>
      );
    case "REJECTED":
      return (
        <p>
          Powód wysłaliśmy e-mailem. Jeśli uważasz, że to pomyłka, daj nam znać.
        </p>
      );
  }
}

/**
 * F8 K1. "Kod nadania" for `state` CODE, "Kod nadania wyślemy e-mailem" for NO_CODE. The page can be opened again later, so
 * the other states have no code and say what happened to the return.
 */
export default function ReturnSubmitted({
  customerReturn,
  hasOtherOrders,
}: {
  customerReturn: CustomerReturn;
  /** Another order of the guest can still be returned, so the page offers to report it separately. */
  hasOtherOrders: boolean;
}) {
  const { state, orderNumber, email, items, products, delivery } =
    customerReturn;
  // The amount is only a promise while the return is open: after the refund it may have been changed.
  const promised =
    state === "CODE" || state === "NO_CODE" || state === "IN_PROGRESS";
  return (
    <div className="grid gap-6 lg:max-w-[68rem] lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-10">
      <div className="grid min-w-0 content-start gap-6">
        <h1 className="text-2xl leading-8 font-medium">{TITLES[state]}</h1>
        <Body customerReturn={customerReturn} />
        {hasOtherOrders && (
          <p>
            Zwracasz też buty z innego zamówienia?{" "}
            <Link
              href="/info/returns/form/orders?all=1"
              prefetch={false}
              className={TEXT_LINK}
            >
              Zgłoś je osobno
            </Link>{" "}
            i wyślij w drugiej paczce.
          </p>
        )}
        <ContactHelp
          lead={
            state === "CODE" || state === "NO_CODE"
              ? "W zgłoszeniu jest pomyłka albo masz pytanie?"
              : "Masz pytanie?"
          }
        />
      </div>
      <aside
        aria-labelledby="submitted-summary"
        className="grid content-start gap-4 rounded-xs bg-card p-4 pt-5 lg:self-start"
      >
        <h2 id="submitted-summary" className="text-lg leading-6 font-medium">
          Zgłoszony zwrot
        </h2>
        <div className="grid gap-2">
          <div className="flex justify-between gap-4">
            <span>Zamówienie</span>
            <span>{orderNumber}</span>
          </div>
          {items.map((item, index) => (
            <div key={index} className="flex justify-between gap-4">
              <span>
                {item.name}
                {item.size ? `, ${item.size}` : ""}
                {item.quantity > 1 ? `, ${pairs(item.quantity)}` : ""}
              </span>
              <span className="whitespace-nowrap">{zloty(item.value)}</span>
            </div>
          ))}
          {promised && delivery > 0 && (
            <div className="flex justify-between gap-4">
              <span>Dostawa</span>
              <span className="whitespace-nowrap">{zloty(delivery)}</span>
            </div>
          )}
          {promised && (
            <div className="flex justify-between gap-4 border-t-2 pt-3 text-xl font-medium">
              <span>Oddamy</span>
              <span className="whitespace-nowrap">
                {zloty(products + delivery)}
              </span>
            </div>
          )}
        </div>
        <p className="break-words text-sm text-muted-foreground">
          Potwierdzenie wysłaliśmy na {email}.
        </p>
      </aside>
    </div>
  );
}
