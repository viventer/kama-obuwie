import { Block, Contact, ItemsList, P, Quote } from "../blocks";
import type { EmailProps, Wording } from "../types";

// `text` is written by an employee. The layout escapes it like any other text.

type Props = EmailProps["held"];

const A: Wording<Props> = {
  subject: () => "Twój zwrot: prosimy o kontakt",
  preview: "Paczka z Twoim zwrotem dotarła. Chcemy coś z Tobą wyjaśnić.",
  heading: "Prosimy o pomoc w sprawie Twojego zwrotu",
  description:
    "Dzień dobry! Paczka już do nas dotarła, dziękujemy. Zanim oddamy pieniądze, chcemy wyjaśnić z Tobą jedną rzecz.",
  sections: ({ text, items, orderNumber }) => [
    <Block key="what" title="Co chcemy wyjaśnić?">
      <Quote>{text}</Quote>
    </Block>,
    <Contact key="contact" title="Jak się z nami skontaktować?">
      <P>
        Napisz na adres poniżej i podaj numer zamówienia <b>{orderNumber}</b>.
        Postaramy się szybko to wyjaśnić.
      </P>
    </Contact>,
    <Block key="items" title="Buty z Twojego zgłoszenia">
      <ItemsList items={items} />
      <P>
        <b>Zamówienie:</b> {orderNumber}
      </P>
    </Block>,
  ],
};

const B: Wording<Props> = {
  subject: () => "Zwrot: potrzebujemy Twojej pomocy w jednej sprawie",
  preview: "Sprawdziliśmy paczkę i chcemy coś z Tobą ustalić przed zwrotem.",
  heading: "Potrzebujemy Twojej pomocy w sprawie zwrotu",
  description:
    "Dziękujemy za odesłanie paczki. Zanim zakończymy zwrot, chcemy się upewnić, że wszystko rozumiemy tak samo.",
  sections: ({ text, items, orderNumber }) => [
    <Block key="what" title="Co zauważyliśmy">
      <P>Po rozpakowaniu paczki zapisaliśmy taką uwagę:</P>
      <Quote>{text}</Quote>
      <P>
        Pieniądze oddamy, gdy to z Tobą ustalimy. Zwrot czeka, nie jest
        odrzucony.
      </P>
    </Block>,
    <Block key="items" title={`Zamówienie ${orderNumber}`}>
      <ItemsList items={items} />
    </Block>,
    <Contact key="contact" title="Napisz do nas, a razem to wyjaśnimy">
      <P>
        Podaj w wiadomości numer zamówienia <b>{orderNumber}</b>. Jeśli wolisz,
        możesz też zadzwonić.
      </P>
    </Contact>,
  ],
};

const C: Wording<Props> = {
  subject: ({ orderNumber }) =>
    `Zwrot zamówienia ${orderNumber}: prosimy o wyjaśnienie`,
  preview: "Paczka dotarła. Zanim oddamy pieniądze, prosimy o kontakt.",
  heading: "Prosimy o wyjaśnienie w sprawie zwrotu",
  description:
    "Paczka dotarła i została sprawdzona. Zwrot pieniędzy czeka na Twoją odpowiedź.",
  sections: ({ text, items, orderNumber }) => [
    <Block key="status" title="Na jakim etapie jest zwrot">
      <P>
        Paczka dotarła do nas. Zwrot jest wstrzymany do czasu wyjaśnienia
        poniższej sprawy. To nie jest decyzja o odmowie.
      </P>
    </Block>,
    <Block key="what" title="Czego dotyczy wyjaśnienie">
      <Quote>{text}</Quote>
    </Block>,
    <Contact key="contact" title="Co zrobić dalej">
      <P>
        Napisz do nas, podając numer zamówienia <b>{orderNumber}</b>. Gdy sprawa
        się wyjaśni, wrócimy do zwrotu pieniędzy.
      </P>
    </Contact>,
    <Block key="items" title="Produkty w zwrocie">
      <ItemsList items={items} />
    </Block>,
  ],
};

export const held = { A, B, C };
