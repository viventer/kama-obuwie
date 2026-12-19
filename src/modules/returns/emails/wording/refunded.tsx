import { Block, Contact, ItemsList, Muted, P, Rows } from "../blocks";
import { zl } from "../format";
import type { EmailProps, Wording } from "../types";
import { arrivalNote, refundWay } from "./shared";

type Props = EmailProps["refunded"];

const rows = ({ products, delivery }: Props): [string, string][] => [
  ["Buty", zl(products)],
  ...(delivery > 0 ? [["Dostawa", zl(delivery)] as [string, string]] : []),
];

const A: Wording<Props> = {
  subject: ({ total }) => `Twój zwrot: wysłaliśmy ${zl(total)}`,
  preview: "Pieniądze za zwrot zostały wysłane.",
  heading: "Pieniądze za zwrot są już w drodze",
  description:
    "Dzień dobry! Dziękujemy za odesłanie butów. Mamy nadzieję, że jeszcze do nas zajrzysz.",
  sections: (email) => [
    <Block key="money" title="Ile oddaliśmy?">
      <Rows rows={rows(email)} total={["Razem", zl(email.total)]} />
      <P>{arrivalNote(email.cashOnDelivery)}</P>
    </Block>,
    <Block key="items" title="Buty, które do nas wróciły">
      <ItemsList items={email.items} />
      <P>
        <b>Zamówienie:</b> {email.orderNumber}
      </P>
    </Block>,
    <Contact key="contact" />,
  ],
};

const B: Wording<Props> = {
  subject: ({ total }) => `Zwrot zakończony: wysłaliśmy ${zl(total)}`,
  preview: "Zwrot jest zakończony, pieniądze są w drodze do Ciebie.",
  heading: "Zwrot zakończony, pieniądze są w drodze",
  description:
    "Dziękujemy za odesłanie butów i za cierpliwość. Poniżej krótkie podsumowanie.",
  sections: (email) => [
    <Block key="money" title="Wysłaliśmy Ci pieniądze">
      <P>
        Zwracamy <b>{zl(email.total)}</b>. {arrivalNote(email.cashOnDelivery)}
      </P>
      <Rows rows={rows(email)} total={["Razem", zl(email.total)]} />
    </Block>,
    <Block key="items" title={`Zamówienie ${email.orderNumber}`}>
      <P>Zwrot dotyczył tych produktów:</P>
      <ItemsList items={email.items} />
      <Muted>Dziękujemy za zakupy w kama-obuwie.pl.</Muted>
    </Block>,
    <Contact key="contact" title="Gdyby coś było niejasne" />,
  ],
};

const C: Wording<Props> = {
  subject: ({ orderNumber, total }) =>
    `Zwrot zamówienia ${orderNumber}: wpłata zwrócona (${zl(total)})`,
  preview: "Wpłata za zwrot została zwrócona.",
  heading: "Wpłata za zwrot została zwrócona",
  description:
    "Zwrot został rozliczony. Poniżej znajdziesz kwotę i sposób, w jaki ją przekazaliśmy.",
  sections: (email) => [
    <Block key="money" title="Rozliczenie zwrotu">
      <Rows
        rows={[["Zamówienie", email.orderNumber], ...rows(email)]}
        total={["Zwrócono", zl(email.total)]}
      />
      <P>Sposób zwrotu: {refundWay(email.cashOnDelivery)}.</P>
      <Muted>{arrivalNote(email.cashOnDelivery)}</Muted>
    </Block>,
    <Block key="items" title="Produkty objęte zwrotem">
      <ItemsList items={email.items} />
    </Block>,
    <Contact key="contact" />,
  ],
};

export const refunded = { A, B, C };
