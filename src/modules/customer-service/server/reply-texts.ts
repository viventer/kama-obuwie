import { returnsAddress } from "@/lib/constants";
import type { ReplyTemplate, ReturnMethod } from "../schemas";

/**
 * Every text of the replies that is written by a person lives in this file, so the draft of reply-texts.md can be changed
 * in one place: the initial tone, the sentences about returning the shoes and the templates of the seed. The facts about the
 * company (exchange, returns, shipping times) are not here: the owner types them in "Ustawienia › Zasady AI › Odpowiedzi".
 * The return address of a claim comes from `src/lib/constants.ts`.
 */

/**
 * The initial value of the field "Ton i sposób pisania" of "Ustawienia › Zasady AI" (F12). Nothing here may repeat or
 * soften a fixed rule of `F10.reply` and `F10.claim`. Only an initial value and the state of the prompt tests: after the
 * first save of the area in the panel, the panel decides.
 */
export const REPLIES_TONE_DEFAULT_RULES = `
- Zaczynaj od „Dzień dobry,” bez imienia. Kończ „Pozdrawiamy” i w nowej linii „Kama Obuwie”.
- Pisz krótko: 2–5 zdań. Najpierw odpowiedź na pytanie, potem szczegóły i co dalej.
- Pisz spokojnie i po ludzku, w liczbie mnogiej („sprawdziliśmy”, „zwrócimy”). Bez emotikonów, wykrzykników i zwrotów urzędowych („uprzejmie informujemy”, „niniejszym”).
- Przepraszaj raz i tylko wtedy, gdy kupujący ma kłopot. Nie tłumacz się i nie spieraj.
- Gdy kupujący jest zdenerwowany, odnieś się do jego sprawy jednym zdaniem, zanim podasz szczegóły.`.trim();

const { name, line1, line2, postalCode, city } = returnsAddress;

/**
 * `{sposob_odeslania}`: a full sentence chosen by code from the way of returning the shoes. The text of the message must
 * hold it unchanged, so the buyer reads what Allegro will do. The own way has the return address of the shop in it: the
 * model never writes an address.
 */
export const RETURN_SENTENCES: Record<
  Exclude<ReturnMethod, "RETURN_NOT_REQUIRED">,
  string
> = {
  RETURN_ALLEGRO_FREE_RETURN:
    "Prosimy o odesłanie butów darmową przesyłką Allegro, etykietę można wygenerować w szczegółach reklamacji.",
  RETURN_REQUIRED_SELLER_LABEL:
    "Prosimy o odesłanie butów z etykietą, którą dołączamy do tej wiadomości. Przesyłka jest na nasz koszt.",
  RETURN_REQUIRED_CUSTOM: `Prosimy o odesłanie butów na adres: ${name}, ${line1}, ${line2}, ${postalCode} ${city}.`,
};

const letter = (text: string): string =>
  `Dzień dobry,\n\n${text}\n\nPozdrawiamy\nKama Obuwie`;

type SeedVariant = Omit<
  ReplyTemplate["variants"][number],
  "updatedBy" | "updatedAt" | "text"
> & { text: string };

type SeedTemplate = Omit<
  ReplyTemplate,
  "variants" | "updatedBy" | "updatedAt"
> & {
  id: string;
  variants: SeedVariant[];
};

const data = (
  id: string,
  name: string,
  rule: NonNullable<SeedVariant["rule"]>,
  text: string,
): SeedVariant => ({
  id,
  name,
  text: letter(text),
  selection: "DATA",
  rule,
  claim: null,
});

const human = (
  id: string,
  name: string,
  text: string,
  claim: SeedVariant["claim"] = null,
): SeedVariant => ({
  id,
  name,
  text: letter(text),
  selection: "HUMAN",
  rule: null,
  claim,
});

/**
 * The templates of spec §8 with the texts of the draft of 2026-12-19, not accepted yet. A request to send the shoes back
 * (C2) promises only a decision after the inspection: no amount and no acceptance, whatever solution is chosen.
 */
export const SEED_TEMPLATES: SeedTemplate[] = [
  {
    id: "A",
    name: "Brak zwrotu wpłaty",
    tabs: ["DISPUTES", "MESSAGES"],
    description:
      "Kupujący pisze, że nie dostał zwrotu pieniędzy po anulowaniu albo zwrocie.",
    variants: [
      data(
        "A1",
        "Zwrot był, informacja nie dotarła",
        "FULL_REFUND",
        "przepraszamy za kłopot. Zwrot w kwocie {kwota_zwrotu} zleciliśmy {data_zwrotu} przez Allegro. Pieniądze wracają tą samą drogą, którą opłacono zamówienie, więc na koncie mogą pojawić się po kilku dniach roboczych. Jeśli nadal ich nie widać, prosimy o wiadomość, sprawdzimy to z Allegro.",
      ),
      data(
        "A2",
        "Zwrotu nie było",
        "NO_REFUND",
        "przepraszamy, zwrot rzeczywiście nie został zlecony. Zrobimy to jeszcze dziś: {kwota_do_zwrotu} wróci tą samą drogą, którą opłacono zamówienie.",
      ),
      data(
        "A3",
        "Zwrot częściowy, jednego rozmiaru zabrakło",
        "PARTIAL_REFUND",
        "przepraszamy za zamieszanie. Rozmiaru {rozmiar} zabrakło w magazynie, dlatego {data_zwrotu} zwróciliśmy za niego {kwota_zwrotu}. Wysłaliśmy o tym SMS, ale widocznie nie dotarł. Pozostała część zamówienia jest bez zmian.",
      ),
    ],
  },
  {
    id: "B",
    name: "Brak części zamówienia",
    tabs: ["DISPUTES", "MESSAGES"],
    description: "W paczce brakuje jednej z zamówionych par.",
    variants: [
      data(
        "B1",
        "Rozmiar niedostępny, zwrot był",
        "CANCELLED_ITEM_REFUNDED",
        "przepraszamy za zamieszanie. Rozmiaru {rozmiar} zabrakło w magazynie, dlatego nie ma go w paczce, a {data_zwrotu} zwróciliśmy za niego {kwota_zwrotu}. Wysłaliśmy o tym SMS, ale widocznie nie dotarł.",
      ),
      human(
        "B2",
        "Nasz błąd, zwrotu nie było",
        "przepraszamy, to nasza pomyłka przy pakowaniu. Za brakujący rozmiar {rozmiar} zwrócimy {kwota_do_zwrotu} jeszcze dziś.",
      ),
    ],
  },
  {
    id: "C",
    name: "Wada towaru: uznanie",
    tabs: ["CLAIMS"],
    description:
      "Reklamacja wady (rozklejenie, pęknięcie, zamek). Tekst składa się z rozwiązania i sposobu odesłania wybranych w oknie uznania.",
    variants: [
      human(
        "C1",
        "Zwrot wpłaty, bez odsyłania",
        "przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy całą kwotę: {kwota_zwrotu}. Butów nie trzeba odsyłać.",
        { resolution: "REFUND", stage: "NO_RETURN" },
      ),
      human(
        "C2",
        "Prośba o odesłanie, każde rozwiązanie",
        "przepraszamy za wadę butów. {sposob_odeslania} Po otrzymaniu butów sprawdzimy je i przekażemy decyzję.",
        { resolution: null, stage: "RETURN_REQUEST" },
      ),
      human(
        "C3",
        "Wymiana na nową parę, bez odsyłania",
        "przepraszamy za wadę butów. Uznajemy reklamację i wyślemy nową parę w rozmiarze {rozmiar}. Wadliwej pary nie trzeba odsyłać.",
        { resolution: "EXCHANGE", stage: "NO_RETURN" },
      ),
      human(
        "C5",
        "Częściowy zwrot, bez odsyłania",
        "przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy część kwoty: {kwota_czesciowa}. Buty zostają u Państwa.",
        { resolution: "PARTIAL_REFUND", stage: "NO_RETURN" },
      ),
      human(
        "C7",
        "Buty dotarły: zwrot wpłaty",
        "buty do nas dotarły, dziękujemy. Uznajemy reklamację i zwrócimy całą kwotę: {kwota_zwrotu}.",
        { resolution: "REFUND", stage: "AFTER_RETURN" },
      ),
      human(
        "C8",
        "Buty dotarły: wymiana",
        "buty do nas dotarły, dziękujemy. Uznajemy reklamację i wyślemy nową parę w rozmiarze {rozmiar}.",
        { resolution: "EXCHANGE", stage: "AFTER_RETURN" },
      ),
      human(
        "C9",
        "Buty dotarły: częściowy zwrot",
        "buty do nas dotarły, dziękujemy. Uznajemy reklamację i zwrócimy część kwoty: {kwota_czesciowa}.",
        { resolution: "PARTIAL_REFUND", stage: "AFTER_RETURN" },
      ),
    ],
  },
  {
    id: "D",
    name: "Wada do 30 dni, buty nieużywane",
    tabs: ["CLAIMS"],
    description:
      "Wada zgłoszona do 30 dni od doręczenia, buty bez śladów użytkowania: odesłanie jak przy zwrocie w 30 dni, potem zwrot wpłaty.",
    variants: [
      human(
        "D1",
        "Odesłanie jak zwrot, potem zwrot wpłaty",
        "przepraszamy za wadę butów. Najprościej będzie potraktować to jak zwrot w ciągu 30 dni. {sposob_odeslania} Po otrzymaniu butów zwrócimy całą kwotę: {kwota_zwrotu}.",
        { resolution: "REFUND", stage: "RETURN_REQUEST" },
      ),
    ],
  },
  {
    id: "E",
    name: "Dostępność rozmiaru",
    tabs: ["MESSAGES"],
    description:
      "Pytanie, czy jest dany rozmiar w ofercie, której dotyczy wiadomość. Inny kolor albo model: bez szablonu.",
    variants: [
      data(
        "E1",
        "Rozmiar dostępny",
        "SIZE_IN_STOCK",
        "dziękujemy za wiadomość. Rozmiar {rozmiar} jest teraz dostępny i można go zamówić bezpośrednio w ofercie.",
      ),
      data(
        "E2",
        "Rozmiar niedostępny",
        "SIZE_OUT_OF_STOCK",
        "dziękujemy za wiadomość. Rozmiaru {rozmiar} niestety teraz nie mamy.",
      ),
    ],
  },
  {
    id: "F",
    name: "Wymiana na inny rozmiar",
    tabs: ["DISPUTES", "MESSAGES"],
    description:
      "Kupujący chce wymienić buty na inny rozmiar. Nie wymieniamy bezpośrednio: zwrot przez formularz Allegro i nowy zakup.",
    variants: [
      data(
        "F1",
        "Rozmiar docelowy dostępny",
        "TARGET_SIZE_IN_STOCK",
        "nie wymieniamy butów bezpośrednio, ale można to zrobić przez zwrot i nowy zakup. Rozmiar {rozmiar_docelowy} jest teraz dostępny w ofercie. Obecną parę prosimy zwrócić przez formularz zwrotu Allegro w ciągu 30 dni od otrzymania, a wpłatę oddamy po otrzymaniu paczki.",
      ),
      data(
        "F2",
        "Rozmiar docelowy niedostępny",
        "TARGET_SIZE_OUT_OF_STOCK",
        "rozmiaru {rozmiar_docelowy} niestety teraz nie mamy, więc nie możemy zaproponować wymiany. Buty można zwrócić przez formularz zwrotu Allegro w ciągu 30 dni od otrzymania, a wpłatę oddamy po otrzymaniu paczki.",
      ),
    ],
  },
];
