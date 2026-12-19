import { Block, Contact, P, StatementBlock } from "../blocks";
import type { EmailProps, Wording } from "../types";
import { refundWay, totalWithDelivery } from "./shared";

// The confirmation when InPost gave no code yet. It has the confirmation of the statement of withdrawal too.

type Props = EmailProps["createdWithoutCode"];

const A: Wording<Props> = {
  subject: () => "Twój zwrot: kod nadania wyślemy osobną wiadomością",
  preview: "Mamy Twoje zgłoszenie zwrotu. Kod nadania prześlemy później.",
  heading: "Dziękujemy, mamy Twoje zgłoszenie zwrotu",
  description:
    "Dzień dobry! Kod nadania wyślemy trochę później. Przepraszamy za to opóźnienie.",
  sections: (email) => [
    <Block key="wait" title="Prosimy o chwilę cierpliwości">
      <P>
        Nie udało nam się teraz pobrać kodu nadania z InPost. Wyślemy Ci go, gdy
        tylko go dostaniemy. Nie musisz zgłaszać zwrotu drugi raz.
      </P>
      <P>
        Prosimy, poczekaj z nadaniem paczki na kod. Od jego otrzymania będzie na
        to 14 dni.
      </P>
    </Block>,
    <StatementBlock
      key="statement"
      title="Buty, które do nas wracają"
      lead="To potwierdzenie, że otrzymaliśmy Twoje oświadczenie o odstąpieniu od umowy."
      email={email}
      submittedAt={email.submittedAt}
    />,
    <Block key="refund">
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
  subject: () => "Zwrot zgłoszony: kod nadania przyślemy w osobnym e-mailu",
  preview: "Przyjęliśmy zgłoszenie zwrotu. Kod nadania przyjdzie osobno.",
  heading: "Przyjęliśmy zgłoszenie zwrotu",
  description:
    "Dziękujemy. Kodu nadania jeszcze nie mamy, ale Twoje zgłoszenie jest już zapisane.",
  sections: (email) => [
    <StatementBlock
      key="statement"
      title="Potwierdzenie zgłoszenia"
      lead="Otrzymaliśmy Twoje oświadczenie o odstąpieniu od umowy. Zapisaliśmy, czego dotyczy i kiedy do nas dotarło. To Twoje potwierdzenie na piśmie."
      email={email}
      submittedAt={email.submittedAt}
    />,
    <Block key="wait" title="Skąd to opóźnienie?">
      <P>
        Przepraszamy, ale nie udało nam się jeszcze pobrać kodu nadania z
        InPost. Nie musisz niczego powtarzać: gdy kod będzie gotowy, wyślemy go
        Ci w osobnym e-mailu.
      </P>
      <P>
        Z nadaniem paczki poczekaj na ten kod. Od jego otrzymania będziesz mieć
        14 dni.
      </P>
    </Block>,
    <Block key="refund" title="A co z pieniędzmi?">
      <P>
        Gdy paczka do nas dotrze, zwykle w ciągu 24 godzin oddamy{" "}
        {totalWithDelivery(email)} {refundWay(email.cashOnDelivery)} i wyślemy
        Ci o tym e-mail.
      </P>
    </Block>,
    <Contact key="contact" title="Wolisz nie czekać? Napisz do nas" />,
  ],
};

const C: Wording<Props> = {
  subject: ({ orderNumber }) =>
    `Zwrot zamówienia ${orderNumber}: czekamy na kod nadania`,
  preview: "Zgłoszenie zwrotu jest zapisane. Kod nadania wyślemy osobno.",
  heading: "Potwierdzenie zgłoszenia zwrotu",
  description:
    "Zgłoszenie jest zapisane. Kod nadania paczki prześlemy w osobnej wiadomości.",
  sections: (email) => [
    <StatementBlock
      key="statement"
      title="Potwierdzenie oświadczenia o odstąpieniu od umowy"
      lead="Niniejszą wiadomością potwierdzamy otrzymanie Twojego oświadczenia o odstąpieniu od umowy sprzedaży."
      email={email}
      submittedAt={email.submittedAt}
    />,
    <Block key="next" title="Co się teraz dzieje">
      <P>
        Nie mamy jeszcze kodu nadania, bo InPost nie wydał go po naszym
        zapytaniu. Przepraszamy za to. Wyślemy go w osobnym e-mailu, gdy tylko
        go dostaniemy.
      </P>
      <P>
        <b>Co robisz Ty:</b> poczekaj z nadaniem paczki na kod. Zwrotu nie
        trzeba zgłaszać ponownie. Od otrzymania kodu będziesz mieć 14 dni na
        nadanie paczki.
      </P>
    </Block>,
    <Block key="refund" title="Zwrot pieniędzy">
      <P>
        Pieniądze ({totalWithDelivery(email)}) oddamy{" "}
        {refundWay(email.cashOnDelivery)}, zwykle w ciągu 24 godzin od
        otrzymania paczki.
      </P>
    </Block>,
    <Contact key="contact" />,
  ],
};

export const createdWithoutCode = { A, B, C };
