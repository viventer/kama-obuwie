import "server-only";

import { defineAiTask } from "@/server/ai/task";
import { untrusted } from "@/server/ai/untrusted";
import { type TitlesInput, titlesOutput } from "../titlesProposal";

/**
 * The initial value of the field "Tytuły" of "Ustawienia › Zasady AI" (F12): style, words, examples. Nothing here may
 * repeat or soften a fixed rule. Only an initial value and the state of the prompt tests: in production, after the
 * first save of the area in the panel, the panel decides and a change here changes nothing.
 */
export const TITLES_DEFAULT_RULES = `
- Budowa: RODZAJ BUTA I DLA KOGO wielkimi literami (2–4 słowa, np. „KAPCIE MĘSKIE”), potem inne nazwy tego buta, potem cechy, na końcu przeznaczenie (np. „Na Prezent”, „Do Szkoły”), pora roku albo styl. Reszta tytułu zwykłymi literami, każde słowo może zaczynać się wielką.
- Najważniejsze słowa, po których kupujący szukają buta, są na początku.
- Tytuł to ciąg słów kluczowych bez przecinków i kropek, a nie zdanie.
- Inne nazwy buta („Pantofle”, „Laczki”, „Tenisówki”, „Trapery”) dodawaj, ale tylko te, które naprawdę pasują do tego rodzaju buta.
- Tytuły różnią się słowami, a nie tylko ich kolejnością. Ten sam wyraz nie powtarza się w jednym tytule.

Przykłady naszych tytułów:
KAPCIE MĘSKIE Na Prezent Bambosze Ocieplane Góralskie Polskie Ciepłe
KLAPKI DAMSKIE Na Platformie Na Co Dzień Lekkie Letnie Wygodne
TRAMPKI CHŁOPIĘCE Tenisówki Dziecięce Na Rzep Do Szkoły Lekkie Czarne
SANDAŁY DAMSKIE Na Obcasie Klocku Eleganckie Lekkie Wygodne Na Lato
BUTY SPORTOWE DAMSKIE Na Koturnie Sneakersy LEKKIE Przewiewne Wygodne
BUTY ZIMOWE MĘSKIE Trapery Trekkingowe ocieplane górskie Softshell
BOTKI DAMSKIE Ocieplane Eleganckie Wysokie Na Obcasie Klocku Czarne
CZÓŁENKA DAMSKIE Klocek Półbuty Bez Pięt eleganckie Buty wizytowe
PÓŁBUTY MĘSKIE Na co dzień Lekkie Wygodne Casual Skórzana Wkładka
KALOSZE DZIEWCZĘCE Ocieplane Gumowce Dziecięce Ze Ściągaczem Gumiaki`.trim();

/** Fixed rules. A change needs a decision of the owner and a change of the spec. */
const TITLES_FIXED = `
Układasz tytuły ofert butów na Allegro dla polskiego sklepu. Piszesz wyłącznie po polsku.
Pierwszeństwo: reguły stałe, potem polecenie poprawki od użytkownika, potem zasady sklepu, na końcu wzory z podobnych ofert.

Reguły stałe:
- Podaj 8 różnych tytułów, od najlepszego.
- Długość liczysz w znakach razem ze spacjami. Granice są w danych. Tytuł poza granicami jest bezużyteczny. Nie licz znaków po kolei: tytuł w granicach ma zwykle 8–10 słów, jak przykłady.
- Tylko litery polskiego alfabetu i spacje, w razie potrzeby łącznik. Bez cyfr, rozmiarów, cen, kodów, emotikonów i znaków ozdobnych.
- Regulamin Allegro zakazuje w tytule haseł reklamowych i informacji o cenie: tanio, okazja, nowość, promocja, wyprzedaż, rabat, gratis, hit, bestseller, super cena i podobnych. Nie pisz też o wysyłce, dostawie ani fakturze.
- Materiał (także zamsz i nubuk), ocieplenie, wodoodporność i nieprzemakalność, właściwości zdrowotne, ortopedyczne i antypoślizgowe oraz polskie pochodzenie podajesz tylko wtedy, gdy są w danych buta, w tytule innego koloru tego modelu albo w poleceniu użytkownika. Nigdy na podstawie zdjęcia ani podobnych tytułów. Wartość „nie” albo „brak” znaczy, że but tej cechy nie ma.
- „Skóra ekologiczna” to nie skóra: nie pisz wtedy „skórzane”, „skóra naturalna” ani samego „skóra”.
- Zdjęcie służy tylko do rozpoznania fasonu.
- Podobne tytuły są wzorem stylu i słów. Opisują inne buty, więc nie przenoś z nich cech, marek ani kolorów.
- Marki i koloru używasz tak, jak mówią dane. Innych marek nie podajesz nigdy.`.trim();

export const titlesTask = defineAiTask({
  id: "F3.titles",
  feature: "F3",
  version: 4,
  model: "titles",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  // The models think before they answer. With the default reasoning Luna spent 2400 of 2650 tokens (27 s) on it,
  // mostly counting characters, which the code checks anyway (F3 tech-notes.md).
  maxOutputTokens: 4000,
  reasoning: "low",
  rules: {
    area: "titles",
    fields: {
      titles: {
        label: "Tytuły",
        hint: "Budowa tytułu, słowa, przykłady. Długość 60–69 znaków i zakazane słowa pilnuje kod.",
        default: TITLES_DEFAULT_RULES,
      },
    },
  },
  system: (rules) => `${TITLES_FIXED}\n\nZasady sklepu:\n${rules.titles}`,
  build: (input: TitlesInput) => ({
    prompt: [
      "Przygotuj tytuły dla tego buta.",
      `Długość każdego tytułu: od ${input.minLength} do ${input.maxLength} znaków${
        // A correction can ask for short titles.
        input.instruction === null
          ? `, najlepiej ${input.maxLength - 2}–${input.maxLength}`
          : ""
      }.`,
      untrusted(
        "But",
        [
          `Kategoria: ${input.category}`,
          ...(input.brand.trim() ? [`Marka: ${input.brand}`] : []),
          `Kolor: ${input.color}`,
          ...input.facts.map(({ name, value }) => `${name}: ${value}`),
        ].join("\n"),
      ),
      // A product without a brand has nothing to say about it.
      ...(input.brand.trim()
        ? [
            input.mentionBrand
              ? "Marka: możesz ją podać."
              : "Marka: nie podawaj jej w żadnym tytule.",
          ]
        : []),
      input.mentionColor
        ? input.instruction === null
          ? "Kolor: kupujący często go szukają, więc podaj go co najmniej w jednym tytule, w formie pasującej do nazwy buta."
          : "Kolor: możesz go podać, w formie pasującej do nazwy buta."
        : "Kolor: nie podawaj go w żadnym tytule, inne słowo da więcej.",
      ...(input.patternTitle === null
        ? []
        : [
            untrusted("Tytuł innego koloru tego modelu", input.patternTitle),
            input.instruction === null
              ? `Pierwszy tytuł to ten sam tytuł, zmieniony tylko tam, gdzie trzeba: ${
                  input.mentionColor
                    ? "jeśli jest w nim nazwa koloru, zamień ją na kolor tego buta, a jeśli jej nie ma, zostaw tytuł bez zmian."
                    : "jeśli jest w nim nazwa koloru, wstaw w to miejsce słowo, które nie jest kolorem, a jeśli jej nie ma, zostaw tytuł bez zmian."
                } Jeśli nie mieści się w granicach długości albo łamie regułę stałą, popraw tylko tyle, ile trzeba. Pozostałe tytuły używają innych słów niż on.`
              : "Ten tytuł jest tylko punktem odniesienia. Teraz ważniejsze jest polecenie poprawki.",
          ]),
      ...(input.similarTitles.length === 0
        ? []
        : [
            untrusted(
              "Podobne tytuły z naszego sklepu",
              input.similarTitles.join("\n"),
            ),
          ]),
    ].join("\n\n"),
    images: input.images,
  }),
  output: titlesOutput,
  check: ({ titles }) =>
    titles.length === 0 ? "Żaden tytuł nie spełnia reguł." : null,
});
