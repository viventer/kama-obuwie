import {
  Block,
  CodeBox,
  Contact,
  ItemsList,
  Muted,
  P,
  Rows,
  Steps,
} from "../blocks";
import { formatDate } from "../format";
import type { EmailProps, Wording } from "../types";
import { refundWay, totalWithDelivery } from "./shared";

type Props = EmailProps["newCode"];

const A: Wording<Props> = {
  subject: ({ code }) => `Twój zwrot: nowy kod nadania ${code}`,
  preview: "Mamy dla Ciebie nowy kod nadania do zwrotu.",
  heading: "Mamy dla Ciebie nowy kod do zwrotu",
  description:
    "Dzień dobry! Prosimy, napisz na paczce tylko ten kod. Poprzedni nie będzie już potrzebny.",
  sections: (email) => [
    <Block key="code" title="Twój kod nadania">
      <CodeBox code={email.code} />
      <P>
        Nadaj paczkę do <b>{formatDate(email.codeExpiresAt)}</b>.
      </P>
    </Block>,
    <Block key="steps" title="Jak nadać paczkę?">
      <Steps
        steps={[
          "Zapakuj buty i zaklej paczkę.",
          "Napisz kod na paczce w widocznym miejscu.",
          "Nadaj paczkę w dowolnym automacie Paczkomat® InPost. Nic nie płacisz.",
        ]}
      />
    </Block>,
    <Block key="items" title="Buty, które do nas wracają">
      <ItemsList items={email.items} />
      <P>
        <b>Zamówienie:</b> {email.orderNumber}
      </P>
      <P>
        <b>Oddamy:</b> {totalWithDelivery(email)}{" "}
        {refundWay(email.cashOnDelivery)}, zwykle w ciągu 24 godzin od
        otrzymania paczki.
      </P>
    </Block>,
    <Contact key="contact" />,
  ],
};

const B: Wording<Props> = {
  subject: ({ code }) => `Zwrot: nowy kod nadania ${code}`,
  preview: "Przygotowaliśmy nowy kod nadania. Na paczce napisz tylko ten.",
  heading: "Przygotowaliśmy nowy kod nadania",
  description:
    "Dziękujemy za cierpliwość. Zwrot zostaje ten sam, zmienił się tylko kod.",
  sections: (email) => [
    <Block key="code" title="Nowy kod nadania">
      <P>Napisz na paczce, proszę, tylko ten kod. Poprzedni możesz pominąć.</P>
      <CodeBox code={email.code} />
      <Muted>Kod jest ważny do {formatDate(email.codeExpiresAt)}.</Muted>
    </Block>,
    <Block key="items" title="Czego dotyczy zwrot">
      <P>Zamówienie {email.orderNumber}:</P>
      <ItemsList items={email.items} />
      <P>
        Gdy paczka do nas dotrze, zwykle w ciągu 24 godzin oddamy{" "}
        {totalWithDelivery(email)} {refundWay(email.cashOnDelivery)}.
      </P>
    </Block>,
    <Contact key="contact" title="Kod nadal nie działa? Napisz do nas" />,
  ],
};

const C: Wording<Props> = {
  subject: ({ orderNumber, code }) =>
    `Zwrot zamówienia ${orderNumber}: nowy kod nadania ${code}`,
  preview: "Nowy kod nadania zastępuje poprzedni.",
  heading: "Nowy kod nadania do zwrotu",
  description:
    "Ten kod zastępuje kod z poprzedniej wiadomości. Prosimy używać wyłącznie nowego.",
  sections: (email) => [
    <Block key="summary" title="Dane zwrotu">
      <Rows
        rows={[
          ["Zamówienie", email.orderNumber],
          ["Nowy kod ważny do", formatDate(email.codeExpiresAt)],
          ["Kwota zwrotu", totalWithDelivery(email)],
        ]}
      />
      <CodeBox code={email.code} />
    </Block>,
    <Block key="steps" title="Co zrobić z nowym kodem">
      <Steps
        steps={[
          "Zapakuj buty. Jeśli kod z poprzedniej wiadomości jest już na paczce, zastąp go nowym.",
          "Napisz nowy kod na paczce w widocznym miejscu.",
          "Nadaj paczkę w dowolnym Paczkomacie InPost.",
        ]}
      />
    </Block>,
    <Block key="items" title="Produkty w zwrocie">
      <ItemsList items={email.items} />
    </Block>,
    <Contact key="contact" />,
  ],
};

export const newCode = { A, B, C };
