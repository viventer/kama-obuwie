import {
  Block,
  Contact,
  LinkButton,
  Muted,
  P,
  PlainLink,
  Steps,
} from "../blocks";
import type { EmailProps, Wording } from "../types";

type Props = EmailProps["link"];

const A: Wording<Props> = {
  subject: () => "Twój link do zgłoszenia zwrotu",
  preview: "Kliknij, żeby wybrać zamówienie, z którego chcesz zwrócić buty.",
  heading: "Pomożemy Ci ze zwrotem",
  description:
    "Dzień dobry! Kliknij przycisk poniżej i wybierz zamówienie, z którego chcesz zwrócić buty.",
  sections: ({ url }) => [
    <Block key="link">
      <LinkButton href={url}>Wybierz zamówienie do zwrotu</LinkButton>
      <Muted>
        Link działa przez 30 minut i tylko raz. Dla bezpieczeństwa nikomu go nie
        przesyłaj.
      </Muted>
      <Muted>
        To nie była Twoja prośba? Nic się nie stało, możesz pominąć tę
        wiadomość.
      </Muted>
    </Block>,
    <Contact key="contact" />,
  ],
};

const B: Wording<Props> = {
  subject: () => "Zgłoszenie zwrotu: link do Twoich zamówień",
  preview:
    "Po kliknięciu zobaczysz swoje zamówienia i wybierzesz buty do zwrotu.",
  heading: "Zwrot butów: wybierz zamówienie",
  description:
    "Dostaliśmy prośbę o link do zgłoszenia zwrotu. Wysyłamy go tylko na ten adres e-mail.",
  sections: ({ url }) => [
    <Block key="link" title="Zacznij od wyboru zamówienia">
      <P>
        Po kliknięciu przycisku zobaczysz swoje zamówienia i wybierzesz to, z
        którego chcesz zwrócić buty. Następnie zaznaczysz produkty i od razu
        dostaniesz kod nadania.
      </P>
      <LinkButton href={url}>Wybierz zamówienie do zwrotu</LinkButton>
      <Muted>
        Jeśli przycisk nie działa, skopiuj ten adres do przeglądarki:
      </Muted>
      <PlainLink href={url} />
    </Block>,
    <Block key="safety" title="Dla Twojego bezpieczeństwa">
      <P>
        Link zadziała tylko raz i tylko przez 30 minut, więc prosimy, nie
        przekazuj go nikomu. Gdy wygaśnie, na stronie zwrotów poprosisz o nowy.
      </P>
      <P>
        Jeśli nie wiesz, skąd ta wiadomość, po prostu ją pomiń. Bez kliknięcia w
        link nic się nie wydarzy.
      </P>
    </Block>,
    <Contact key="contact" title="Wolisz porozmawiać z nami?" />,
  ],
};

const C: Wording<Props> = {
  subject: () => "Link do zgłoszenia zwrotu w kama-obuwie.pl",
  preview: "Link do zgłoszenia zwrotu jest ważny 30 minut i działa jeden raz.",
  heading: "Link do zgłoszenia zwrotu",
  description:
    "Poniższy link prowadzi do listy Twoich zamówień, z których możesz zgłosić zwrot.",
  sections: ({ url }) => [
    <Block key="how" title="Jak to działa">
      <Steps
        steps={[
          "Kliknij przycisk poniżej.",
          "Wybierz zamówienie i zaznacz buty, które zwracasz.",
          "Zobaczysz kod nadania. Wyślemy go też e-mailem.",
        ]}
      />
      <LinkButton href={url}>Zgłoś zwrot z zamówienia</LinkButton>
      <PlainLink href={url} />
    </Block>,
    <Block key="valid" title="Ważne">
      <P>
        Link jest ważny 30 minut i można go użyć jeden raz. Prosimy, nie
        przesyłaj go dalej.
      </P>
      <P>Jeśli ta prośba nie pochodzi od Ciebie, nie musisz nic robić.</P>
    </Block>,
    <Contact key="contact" />,
  ],
};

export const link = { A, B, C };
