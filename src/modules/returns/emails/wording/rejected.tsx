import { Block, Contact, ItemsList, Muted, P, Quote } from "../blocks";
import type { EmailProps, Wording } from "../types";

// `message` is written by an employee. When `askAboutParcel` is false there is nothing to send back (an empty parcel,
// a return reported for another order), so the e-mail does not ask what to do with it (spec §3.5).

type Props = EmailProps["rejected"];

const A: Wording<Props> = {
  subject: () => "Twój zwrot: niestety nie możemy go przyjąć",
  preview: "Sprawdziliśmy Twoją paczkę. Powód decyzji jest w tej wiadomości.",
  heading: "Niestety nie możemy przyjąć tego zwrotu",
  description:
    "Dzień dobry! Sprawdziliśmy Twoją paczkę. Przykro nam, ale nie możemy zrealizować tego zwrotu. Powód jest poniżej.",
  sections: ({ message, askAboutParcel, items, orderNumber }) => [
    <Block key="reason" title="Z jakiego powodu?">
      <Quote>{message}</Quote>
      <P>Jeśli uważasz, że to pomyłka, daj nam znać.</P>
    </Block>,
    askAboutParcel ? (
      <Contact key="contact" title="Co zrobić z Twoją paczką?">
        <P>
          Paczka czeka u nas. Możemy odesłać ją do Ciebie albo na inny adres,
          który nam podasz.
        </P>
        <P>
          Napisz albo zadzwoń. Prosimy, podaj numer zamówienia{" "}
          <b>{orderNumber}</b>.
        </P>
      </Contact>
    ) : (
      <Contact key="contact" />
    ),
    <Block key="items" title="Buty z Twojego zgłoszenia">
      <ItemsList items={items} />
      <P>
        <b>Zamówienie:</b> {orderNumber}
      </P>
    </Block>,
  ],
};

const B: Wording<Props> = {
  subject: () => "Zwrot: przykro nam, nie możemy go przyjąć",
  preview:
    "Dziękujemy za odesłanie paczki. Niestety zwrot nie może być zrealizowany.",
  heading: "Przykro nam, nie możemy przyjąć zwrotu",
  description:
    "Dziękujemy za odesłanie paczki. Sprawdziliśmy ją dokładnie i niestety nie możemy zrealizować zwrotu.",
  sections: ({ message, askAboutParcel, items, orderNumber }) => [
    <Block key="reason" title="Dlaczego?">
      <P>Tak wygląda to z naszej strony:</P>
      <Quote>{message}</Quote>
      <P>
        Rozumiemy, że to nie jest wiadomość, na którą czekasz. Jeśli widzisz to
        inaczej albo coś nas ominęło, napisz do nas. Chętnie jeszcze raz
        spojrzymy na sprawę.
      </P>
    </Block>,
    ...(askAboutParcel
      ? [
          <Block key="parcel" title="Twoja paczka">
            <P>
              Paczka jest u nas i nie chcemy jej zatrzymywać. Daj nam znać, czy
              mamy odesłać ją na adres z zamówienia, czy na inny, który nam
              podasz. Wystarczy krótka wiadomość albo telefon z numerem
              zamówienia <b>{orderNumber}</b>.
            </P>
          </Block>,
        ]
      : []),
    <Block key="items" title={`Zamówienie ${orderNumber}`}>
      <ItemsList items={items} />
    </Block>,
    <Contact key="contact" title="Jesteśmy do dyspozycji" />,
  ],
};

const C: Wording<Props> = {
  subject: ({ orderNumber }) =>
    `Zwrot zamówienia ${orderNumber}: nie możemy go zrealizować`,
  preview: "Informacja o zwrocie po sprawdzeniu paczki.",
  heading: "Nie możemy zrealizować zwrotu",
  description:
    "Po sprawdzeniu paczki informujemy, że zwrot nie może zostać zrealizowany. Poniżej opisujemy powód.",
  sections: ({ message, askAboutParcel, items, orderNumber }) => [
    <Block key="items" title="Czego dotyczy decyzja">
      <P>Zamówienie {orderNumber}:</P>
      <ItemsList items={items} />
    </Block>,
    <Block key="reason" title="Powód">
      <Quote>{message}</Quote>
      <Muted>
        Jeśli to Twoim zdaniem pomyłka, napisz do nas. Sprawdzimy sprawę
        ponownie.
      </Muted>
    </Block>,
    ...(askAboutParcel
      ? [
          <Block key="parcel" title="Co dalej z paczką">
            <P>
              Paczka czeka u nas. Poinformuj nas, proszę, czy odesłać ją na
              adres z zamówienia, czy na inny. Możesz napisać albo zadzwonić,
              podając numer zamówienia <b>{orderNumber}</b>.
            </P>
          </Block>,
        ]
      : []),
    <Contact key="contact" />,
  ],
};

export const rejected = { A, B, C };
