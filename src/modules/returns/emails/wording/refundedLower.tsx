import { Block, Contact, ItemsList, Muted, P, Quote, Rows } from "../blocks";
import { zl } from "../format";
import type { EmailProps, Wording } from "../types";
import { arrivalNote } from "./shared";

// The money was sent, but less than products + delivery. `changeReason` is written by an employee.

type Props = EmailProps["refundedLower"];

const reduction = ({ products, delivery, total }: Props): number =>
  Math.max(0, products + delivery - total);

const rows = (email: Props): [string, string][] => [
  ["Buty", zl(email.products)],
  ...(email.delivery > 0
    ? [["Dostawa", zl(email.delivery)] as [string, string]]
    : []),
  ["Obniżenie kwoty", `−${zl(reduction(email))}`],
];

const A: Wording<Props> = {
  subject: ({ total }) =>
    `Twój zwrot: wysłaliśmy ${zl(total)} i wyjaśniamy różnicę`,
  preview:
    "Pieniądze za zwrot zostały wysłane, w niższej kwocie. Powód jest w środku.",
  heading: "Pieniądze za zwrot są już w drodze",
  description:
    "Dzień dobry! Dziękujemy za odesłanie butów. Tym razem kwota jest niższa, a powód znajdziesz poniżej.",
  sections: (email) => [
    <Block key="money" title="Ile oddaliśmy?">
      <Rows rows={rows(email)} total={["Razem", zl(email.total)]} />
      <P>{arrivalNote(email.cashOnDelivery)}</P>
    </Block>,
    <Block key="why" title="Dlaczego kwota jest niższa?">
      <Quote>{email.changeReason}</Quote>
      <P>Jeśli widzisz to inaczej, napisz do nas. Chętnie wrócimy do sprawy.</P>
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
  subject: ({ total }) =>
    `Zwrot zakończony: wysłaliśmy ${zl(total)}, wyjaśniamy różnicę`,
  preview: "Zwrot jest zakończony. Kwota jest niższa, wyjaśniamy dlaczego.",
  heading: "Wysłaliśmy pieniądze za zwrot, w niższej kwocie",
  description:
    "Dziękujemy za odesłanie butów. Wiemy, że niższa kwota może być niespodzianką, dlatego od razu piszemy, skąd się wzięła.",
  sections: (email) => [
    <Block key="why" title="Skąd różnica?">
      <P>Po sprawdzeniu butów zapisaliśmy:</P>
      <Quote>{email.changeReason}</Quote>
      <P>Jeśli widzisz to inaczej, napisz do nas. Chętnie wrócimy do sprawy.</P>
    </Block>,
    <Block key="money" title="Co wysłaliśmy">
      <P>
        Zwracamy <b>{zl(email.total)}</b>. {arrivalNote(email.cashOnDelivery)}
      </P>
      <Rows rows={rows(email)} total={["Razem", zl(email.total)]} />
    </Block>,
    <Block key="items" title={`Zamówienie ${email.orderNumber}`}>
      <ItemsList items={email.items} />
    </Block>,
    <Contact key="contact" title="Porozmawiajmy, jeśli coś jest niejasne" />,
  ],
};

const C: Wording<Props> = {
  subject: ({ orderNumber, total }) =>
    `Zwrot zamówienia ${orderNumber}: wpłata zwrócona w kwocie ${zl(total)}`,
  preview:
    "Wpłata za zwrot została zwrócona w niższej kwocie. Powód jest w środku.",
  heading: "Zwrot rozliczony w niższej kwocie",
  description:
    "Zwrot został rozliczony. Kwota jest niższa niż wartość zwróconych produktów. Powód opisujemy poniżej.",
  sections: (email) => [
    <Block key="money" title="Rozliczenie zwrotu">
      <Rows
        rows={[["Zamówienie", email.orderNumber], ...rows(email)]}
        total={["Zwrócono", zl(email.total)]}
      />
      <Muted>{arrivalNote(email.cashOnDelivery)}</Muted>
    </Block>,
    <Block key="why" title="Powód obniżenia kwoty">
      <Quote>{email.changeReason}</Quote>
      <Muted>
        Jeśli masz inne zdanie, napisz do nas. Sprawdzimy sprawę ponownie.
      </Muted>
    </Block>,
    <Block key="items" title="Produkty objęte zwrotem">
      <ItemsList items={email.items} />
    </Block>,
    <Contact key="contact" />,
  ],
};

export const refundedLower = { A, B, C };
