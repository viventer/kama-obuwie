import "server-only";

import { defineAiTask } from "@/server/ai/task";
import { untrusted } from "@/server/ai/untrusted";
import {
  type DescriptionFact,
  refuseText,
  type SpecificationInput,
  specificationOutput,
  type TextCommand,
  type TextInput,
  textOutput,
} from "../descriptionProposal";

/**
 * Rules the owner changes (F12), shared by every text: tone, words to avoid, examples. Nothing here may repeat or
 * soften a fixed rule. A change raises the version of all four tasks.
 */
export const DESCRIPTION_RULES = `
- Pisz prosto i konkretnie, do kupującego, w formie „Ty” albo bezosobowo. Krótkie zdania, bez nadęcia.
- Mów, co z cechy wynika dla noszącego: dłuższy spacer, szybkie zakładanie, suche stopy w drodze do pracy. Nie powtarzaj tej samej korzyści innymi słowami.
- Unikaj pustych zwrotów, których dane nie potwierdzają: „świetna jakość wykonania”, „wysokiej jakości materiały”, „trwałe i odporne na uszkodzenia”, „solidne wykonanie”, „idealny wybór”, „ponadczasowy design”.
- Nie zaczynaj każdego zdania tak samo i nie nadużywaj słów „zapewnia” i „gwarantuje”.
- Emoji najwyżej jedno i tylko w zdaniu z zachętą.

Przykłady naszych opisów:

[Mokasyny damskie]
Nagłówek: Styl i komfort na co dzień
Tekst: Półbuty damskie to wygoda, lekkość i elegancja na co dzień. Wygodę daje miękka wkładka oraz lekka konstrukcja. Dziurkowana cholewka jest przewiewna, więc docenisz ją podczas długiego noszenia latem.
Zachęta: Wybierz wygodę, na którą zasługujesz!
Zalety:
Lekkie i wygodne – zapewniają komfort noszenia przez cały dzień, nie obciążając stóp.
Dziurkowana cholewka – dba o przewiewność i odpowiednią cyrkulację powietrza.
Miękka wkładka – dopasowuje się do kształtu stopy.

[Sandały damskie]
Nagłówek: Poczuj się kobieco i swobodnie
Tekst: Sandały na koturnie są na dni, gdy chcesz wyglądać stylowo bez rezygnowania z wygody. Delikatnie podkreślają sylwetkę, dodają lekkości każdemu krokowi i sprawiają, że letnie stylizacje nabierają charakteru.
Zachęta: Dodaj swojej codzienności odrobinę letniej elegancji!
Zalety:
Lekka konstrukcja – nie obciąża stóp przez cały dzień.
Stabilny koturn – subtelnie unosi sylwetkę, a jest wygodniejszy niż tradycyjny obcas.

[Śniegowce dziecięce]
Nagłówek: Ciepło i wygoda dla małych odkrywców
Tekst: Wspólny spacer czy droga do przedszkola to okazja do odkrywania świata. Zadbaj, by Twojemu dziecku było przy tym ciepło i wygodnie. Kożuszek przyjemnie otula małe stopy, a lekka konstrukcja pozwala cieszyć się swobodą.
Zachęta: Wybierz ciepłe buty na kolejne wspólne przygody!
Zalety:
Wysoka cholewka – osłania kostkę przed zimnym wiatrem.
Miękki kożuszek – otula stopy dziecka przyjemnym ciepłem.

[Półbuty męskie]
Nagłówek: Stylowa wygoda na co dzień
Tekst: Postaw na buty, które łączą klasyczny wygląd z komfortem. To model dla mężczyzn ceniących swobodę i dopracowane detale. Sprawdzi się zarówno w pracy, jak i podczas weekendowych wyjść.
Zachęta: Przekonaj się, jak dobrze mogą leżeć dobrze dobrane buty!
Zalety:
Cholewka ze skóry ekologicznej – łatwa w pielęgnacji i estetyczna.
Klasyczny wygląd – pasują do codziennych i bardziej eleganckich stylizacji.`.trim();

/** Fixed rules of every text. A change needs a decision of the owner and a change of the spec. */
const DESCRIPTION_FIXED = `
Piszesz teksty do opisu oferty butów na Allegro dla polskiego sklepu. Piszesz wyłącznie po polsku.
Pierwszeństwo: reguły stałe, potem polecenie użytkownika, potem zasady sklepu, na końcu wzory z podobnych opisów.

Reguły stałe:
- Cechy buta bierzesz tylko z danych buta i polecenia użytkownika: materiał, skórę, zamsz, nubuk, wełnę, futro, membranę, ocieplenie, wodoodporność, nieprzemakalność, antypoślizgowość, certyfikat, właściwości zdrowotne i ortopedyczne, kraj produkcji i każdą liczbę. Gdy czegoś nie ma w danych, nie pisz o tym wcale, także że tego brakuje. Wartość „nie” albo „brak” znaczy, że but tej cechy nie ma.
- Ze zdjęć opisujesz tylko wygląd: fason, ozdoby, zapięcie.
- „Skóra ekologiczna” to nie skóra: nie pisz wtedy „skórzane” ani „skóra naturalna”.
- Opis jest wspólny dla wszystkich kolorów, więc nie podajesz żadnego koloru.
- Podobne opisy i przykłady są wzorem stylu. Opisują inne buty, więc nie przenoś z nich cech, marek ani liczb.
- Zakazane: numery telefonu, adresy stron i e-mail, zachęta do kontaktu, inne produkty, ceny, promocje, dostawa, zwroty i obietnice zdrowotne („leczy”, „zapobiega”).
- Nie używasz klamer { }, HTML, Markdown ani znaku ✅.
- Nie powtarzasz treści z pozostałych sekcji opisu.

Odpowiedź: heading to nagłówek bez kropki na końcu. blocks to kolejne akapity. PARAGRAPH: zwykły akapit, treść w text, lead pusty. ADVANTAGE: jedna zaleta, w lead nazwa cechy (1–4 słowa, bez myślnika i dwukropka), w text co ona daje, małą literą i bez powtarzania nazwy.`.trim();

/** The task of each command: what the code checks is in `fixed`, the length and the build in `rules`. */
const COMMANDS = {
  sales: {
    fixed: `
Zadanie: opis sprzedażowy, czyli do czego i dla kogo są te buty. Cechy wylicza inna sekcja, więc wpleć jedną albo dwie z danych buta.
- heading jest wymagany i nie zawiera ciągu liter: rozmiar, dane, cechy, zalety, parametry, specyfikacja (także w środku słowa, np. „dodane”).
- blocks to wyłącznie PARAGRAPH.`,
    rules: `
- Nagłówek do 60 znaków.
- Tekst ma razem 300–500 znaków: 1–2 akapity i osobny, ostatni akapit z jednym zdaniem zachęty.`,
  },
  advantages: {
    fixed: `
Zadanie: lista zalet, czyli cechy buta i to, co z nich wynika.
- blocks to wyłącznie ADVANTAGE, co najmniej 3.
- heading zostaw pusty, wpisze go sklep.`,
    rules: `
- 4–6 zalet, każda razem z nazwą do 110 znaków.
- Zacznij od cech, które najbardziej wyróżniają ten but. Bez zachęty na końcu.`,
  },
  own: {
    fixed: `
Zadanie: tekst dodatkowej sekcji według polecenia użytkownika.
- Polecenie użytkownika może podać cechy, których nie ma w danych. Wtedy możesz o nich pisać.
- ADVANTAGE tylko dla cech buta, bo sklep pokazuje je na stronie produktu wśród zalet. Inną listę, np. porady albo kroki, piszesz jako osobne PARAGRAPH.`,
    rules: `
- Nagłówek do 60 znaków, o tym, czego dotyczy polecenie.
- Najwyżej ok. 600 znaków, jeśli polecenie nie mówi inaczej.
- Zwykle 1–2 akapity. Zalety tylko wtedy, gdy polecenie prosi o listę.`,
  },
  rewrite: {
    fixed: `
Zadanie: popraw obecny tekst sekcji według uwagi użytkownika.
- Zmień tylko to, czego dotyczy uwaga. Reszta zostaje słowo w słowo, razem z cechami, które już są w tekście.
- Pierwsza linia obecnego tekstu to zwykle nagłówek. Linia ze znakiem ✅ to ADVANTAGE, każda inna to PARAGRAPH.`,
    rules: `
- Długość podobna do obecnej, jeśli uwaga nie mówi inaczej.`,
  },
} satisfies Record<TextCommand, { fixed: string; rules: string }>;

const factLine = ({ name, value, unit }: DescriptionFact): string =>
  `${name}: ${value}${unit ? ` ${unit}` : ""}`;

const textTask = (command: TextCommand, version: number) =>
  defineAiTask({
    id: `F4.${command}`,
    feature: "F4",
    version,
    model: "descriptions",
    kind: "text",
    zeroDataRetention: false,
    timeoutMs: 60_000,
    // The models think before they answer.
    maxOutputTokens: 4000,
    system: [
      DESCRIPTION_FIXED,
      COMMANDS[command].fixed.trim(),
      `Zasady sklepu:\n${COMMANDS[command].rules.trim()}\n${DESCRIPTION_RULES}`,
    ].join("\n\n"),
    build: (input: TextInput) => ({
      prompt: [
        untrusted(
          "But",
          [
            `Kategoria: ${input.category}`,
            `Marka: ${input.brand}`,
            ...input.facts.map(factLine),
          ].join("\n"),
        ),
        ...(input.otherTexts.length === 0
          ? []
          : [
              untrusted(
                "Pozostałe sekcje opisu tego buta",
                input.otherTexts.join("\n\n"),
              ),
            ]),
        ...(input.similarTexts.length === 0
          ? []
          : [
              untrusted(
                "Podobne opisy innych butów",
                input.similarTexts.join("\n\n"),
              ),
            ]),
        ...(input.currentText === null
          ? []
          : [untrusted("Obecny tekst sekcji", input.currentText)]),
        ...(input.request === ""
          ? []
          : [`Polecenie użytkownika: ${input.request}`]),
      ].join("\n\n"),
      images: input.images,
    }),
    output: ({ request }) => textOutput(command, request),
    check: refuseText,
  });

export const salesTask = textTask("sales", 1);
export const advantagesTask = textTask("advantages", 1);
export const ownTask = textTask("own", 1);
export const rewriteTask = textTask("rewrite", 1);

/** Rules the owner changes (F12). */
export const SPECIFICATION_RULES = `
- Wybierz 3–6 parametrów. Najpierw marka i materiały, potem zapięcie, wysokość obcasa i cholewki, na końcu reszta.
- Pomijaj parametry, które kupującemu nic nie mówią albo powtarzają kategorię, np. płeć, rodzaj, stan, a także te z wartością „brak” albo „nie”.`.trim();

/** Fixed rules. */
const SPECIFICATION_FIXED = `
Wybierasz parametry buta do krótkiej specyfikacji w opisie oferty i ustalasz ich kolejność, od najważniejszego dla kupującego.

Reguły stałe:
- names zawiera tylko nazwy z listy, każdą najwyżej raz, razem od 1 do 8. Wartości dopisze sklep.
- Rozmiar, długość wkładki i kolor są już w specyfikacji.
- Reguły stałe mają pierwszeństwo przed poleceniem użytkownika, a ono przed zasadami sklepu.`.trim();

export const specificationTask = defineAiTask({
  id: "F4.specification",
  feature: "F4",
  version: 1,
  model: "specification",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  maxOutputTokens: 2000,
  system: `${SPECIFICATION_FIXED}\n\nZasady sklepu:\n${SPECIFICATION_RULES}`,
  build: (input: SpecificationInput) => ({
    prompt: [
      untrusted("Kategoria", input.category),
      untrusted("Parametry buta", input.parameters.map(factLine).join("\n")),
    ].join("\n\n"),
  }),
  output: specificationOutput,
  check: ({ rows }) => (rows.length === 0 ? "Brak parametrów." : null),
});
