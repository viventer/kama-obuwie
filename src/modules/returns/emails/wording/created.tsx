import {
  Block,
  CodeBox,
  Contact,
  Muted,
  P,
  Rows,
  StatementBlock,
  Steps,
} from "../blocks";
import { formatDate } from "../format";
import type { EmailProps, Wording } from "../types";
import { refundWay, totalWithDelivery } from "./shared";

// The confirmation with the code. Every version holds the confirmation of the statement of withdrawal
// (`StatementBlock`): the law asks for it, so it is not a part of the wording to choose.

type Props = EmailProps["created"];

const A: Wording<Props> = {
  subject: ({ code }) => `Twój zwrot: kod nadania ${code}`,
  preview: "Mamy Twoje zgłoszenie zwrotu. Kod nadania jest w tej wiadomości.",
  heading: "Dziękujemy, mamy Twoje zgłoszenie zwrotu",
  description:
    "Dzień dobry! Poniżej jest kod nadania. Wystarczy napisać go na paczce i zanieść ją do Paczkomatu.",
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
  subject: ({ code }) => `Zwrot zgłoszony: kod nadania ${code}`,
  preview:
    "Przyjęliśmy zgłoszenie zwrotu. W środku kod nadania i dalsze kroki.",
  heading: "Przyjęliśmy zgłoszenie zwrotu",
  description:
    "Dziękujemy. Wszystko, czego potrzebujesz, żeby odesłać buty, znajdziesz w tej wiadomości.",
  sections: (email) => [
    <StatementBlock
      key="statement"
      title="Potwierdzenie zgłoszenia"
      lead="Otrzymaliśmy Twoje oświadczenie o odstąpieniu od umowy. Zapisaliśmy, czego dotyczy i kiedy do nas dotarło. To Twoje potwierdzenie na piśmie."
      email={email}
      submittedAt={email.submittedAt}
    />,
    <Block key="code" title="Kod nadania">
      <P>Napisz go na paczce w widocznym miejscu. Nie potrzebujesz drukarki.</P>
      <CodeBox code={email.code} />
      <Muted>Kod jest ważny do {formatDate(email.codeExpiresAt)}.</Muted>
    </Block>,
    <Block key="send" title="Co dalej z paczką?">
      <P>
        Zapakuj buty i zanieś paczkę do dowolnego Paczkomatu InPost. Nadanie
        jest dla Ciebie bezpłatne.
      </P>
    </Block>,
    <Block key="refund" title="A co z pieniędzmi?">
      <P>
        Gdy paczka do nas dotrze, zwykle w ciągu 24 godzin oddamy{" "}
        {totalWithDelivery(email)} {refundWay(email.cashOnDelivery)} i wyślemy
        Ci o tym e-mail.
      </P>
    </Block>,
    <Contact key="contact" title="Coś się nie zgadza? Napisz do nas" />,
  ],
};

const C: Wording<Props> = {
  subject: ({ orderNumber, code }) =>
    `Zwrot zamówienia ${orderNumber}: kod nadania ${code}`,
  preview: "Potwierdzenie zgłoszenia zwrotu i kod nadania paczki.",
  heading: "Potwierdzenie zgłoszenia zwrotu",
  description:
    "Przyjęliśmy zgłoszenie zwrotu. Poniżej znajdziesz potwierdzenie oraz kod nadania.",
  sections: (email) => [
    <Block key="summary" title="Podsumowanie zwrotu">
      <Rows
        rows={[
          ["Zamówienie", email.orderNumber],
          ["Kod nadania ważny do", formatDate(email.codeExpiresAt)],
          ["Kwota zwrotu", totalWithDelivery(email)],
        ]}
      />
      <CodeBox code={email.code} />
    </Block>,
    <Block key="steps" title="Nadanie paczki w trzech krokach">
      <Steps
        steps={[
          <>
            <b>Zapakuj buty.</b> Wystarczy zwykłe, szczelne opakowanie.
          </>,
          <>
            <b>Napisz kod na paczce.</b> Zrób to w widocznym miejscu. Etykieta
            nie jest potrzebna.
          </>,
          <>
            <b>Nadaj paczkę.</b> Możesz to zrobić w dowolnym Paczkomacie InPost,
            bez opłat.
          </>,
        ]}
      />
    </Block>,
    <StatementBlock
      key="statement"
      title="Potwierdzenie oświadczenia o odstąpieniu od umowy"
      lead="Niniejszą wiadomością potwierdzamy otrzymanie Twojego oświadczenia o odstąpieniu od umowy sprzedaży."
      email={email}
      submittedAt={email.submittedAt}
    />,
    <Block key="refund" title="Zwrot pieniędzy">
      <P>
        Pieniądze oddamy {refundWay(email.cashOnDelivery)}, zwykle w ciągu 24
        godzin od otrzymania paczki. Napiszemy do Ciebie, gdy to zrobimy.
      </P>
    </Block>,
    <Contact key="contact" />,
  ],
};

export const created = { A, B, C };
