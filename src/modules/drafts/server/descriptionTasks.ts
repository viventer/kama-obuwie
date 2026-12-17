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
- Pisz prosto, płynnie i konkretnie, do kupującego, w formie „Ty” albo bezosobowo. Bez nachalnych superlatywów, fałszywej pilności i porównań z konkurencją.
- Zamieniaj cechy w korzyści dla noszącego, dopasowane do rodzaju buta, sezonu i odbiorcy: ciepło zimą, przewiewność latem, wygoda w drodze do pracy. Nie przenoś zimowego przekazu na sandały ani kobiecego tonu na każdy but.
- Nie pisz zdań „[buty] mają [cechę]” ani „ten model posiada”, „buty wyposażono w”. Zacznij od korzyści albo sytuacji kupującego, a cechę nazwij, gdy ją wyjaśnia, np. „Trzy rzepy pozwalają szybko dopasować buty do stopy”.
- Usuwaj oczywistości i wypełniacze: „podczas chodzenia”, „gdy wychodzisz z domu”, „gdy temperatura spada”, „ułatwia zakładanie i zdejmowanie”. Konkretny kontekst zostaw, gdy pokazuje wartość, np. „gdy spieszysz się do pracy”, „nawet podczas dłuższych spacerów”.
- Nie dopowiadaj więcej, niż mówią dane: „ciepłe” to nie „gęste”, ocieplenie to nie ochrona przed mrozem, antypoślizgowa podeszwa poprawia przyczepność, ale nie chroni przed upadkiem, a wysokość cholewki nie mówi, gdzie sięga na nodze.
- Unikaj pustych zwrotów: „najwyższej jakości”, „wysokiej jakości materiały”, „świetna jakość wykonania”, „solidne wykonanie”, „trwałe”, „idealny wybór”, „ponadczasowy design”. Nie nadużywaj „zapewnia” i „gwarantuje”.
- Bez emoji.

Przykłady zaakceptowanych tekstów. Opisują inne buty, więc nie przenoś z nich cech:

[Opis sprzedażowy: damskie czarne botki z ocieplaniem, bocznym zamkiem, bez sznurowadeł]
Nagłówek: Ciesz się komfortem w chłodniejsze dni
Tekst: Poranny spacer, zakupy czy droga do pracy — zadbaj o wygodę, która pozwoli Ci skupić się na swoich planach. Gęste, przyjemne ocieplenie otula stopy, dzięki czemu chłodne poranki mniej zniechęcają do wyjścia, a boczny zamek oszczędza codziennego sznurowania. Prosty, czarny fason łatwo połączysz z ulubioną kurtką lub płaszczem, zyskując praktyczną parę na codzienne wyjścia bez zastanawiania się, czy pasuje do reszty stroju.
Zachęta: Wybierz botki, z którymi polubisz chłodniejsze dni!

[Zalety: zimowe kozaki damskie z zamszu syntetycznego, lekko ocieplane, z szerokim przodem i niskim obcasem]
lead: Antypoślizgowa podeszwa, text: poprawia przyczepność i pewność kroku na śliskich, zimowych chodnikach.
lead: Wysoka cholewka, text: osłania łydki przed chłodem i świetnie komponuje się z sukienkami.
lead: Stabilny obcas, text: dodaje elegancji bez rezygnowania z wygody.
lead: Lekka konstrukcja, text: nie obciąża stóp nawet podczas dłuższych spacerów.
lead: Swoboda palców, text: zapewnia więcej miejsca z przodu, ograniczając ucisk.
lead: Boczny zamek, text: pozwala sprawnie założyć buty, gdy spieszysz się do pracy.
lead: Zamszowe wykończenie, text: dodaje elegancji i pasuje do wielu jesienno-zimowych stylizacji.`.trim();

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

Odpowiedź: heading to nagłówek bez kropki na końcu. blocks to kolejne akapity. PARAGRAPH: zwykły akapit, treść w text, lead pusty. ADVANTAGE: jedna zaleta jako jedno zdanie. lead to jego podmiot, czyli nazwa cechy (1–3 słowa, wielką literą, bez myślnika i dwukropka). text to reszta zdania, od orzeczenia, małą literą i z kropką na końcu. Dobrze: lead „Antypoślizgowa podeszwa”, text „poprawia przyczepność na zimowych chodnikach.”. Źle: lead „Pewny krok”, text „antypoślizgowa podeszwa poprawia przyczepność.”, bo text ma własny podmiot.`.trim();

/** The task of each command: what the code checks is in `fixed`, the length and the build in `rules`. */
const COMMANDS = {
  sales: {
    fixed: `
Zadanie: opis sprzedażowy, czyli do czego i dla kogo są te buty. Cechy wylicza inna sekcja, więc wpleć jedną albo dwie z danych buta.
- heading jest wymagany i nie zawiera ciągu liter: rozmiar, dane, cechy, zalety, parametry, specyfikacja (także w środku słowa, np. „dodane”).
- blocks to wyłącznie PARAGRAPH.`,
    rules: `
- Nagłówek do 60 znaków. Obiecuje korzyść, która pasuje do buta, bez przesady: stonowanym botkom nie pisz „Poczuj się kobieco”.
- Jeden akapit, 3–4 zdania, około 60–90 słów, i osobny, ostatni akapit z jednym krótkim zdaniem zachęty. Nie wydłużaj tekstu na siłę.
- Zacznij od sytuacji albo potrzeby kupującego i prowadź jeden przekaz: dlaczego ta para na nią odpowiada. W całym akapicie nazwij najwyżej dwie cechy buta, także te widoczne na zdjęciach. Resztę wylicza lista zalet, więc nie zamieniaj jej na zdania.
- Zachęta pasuje do głównej korzyści, np. „Wybierz śniegowce, w których chętnie wyjdziesz na zimowy spacer!”. Nie kopiuj jej z przykładu.`,
  },
  advantages: {
    fixed: `
Zadanie: lista zalet, czyli cechy buta i to, co z nich wynika.
- blocks to wyłącznie ADVANTAGE, co najmniej 3.
- heading zostaw pusty, wpisze go sklep.`,
    rules: `
- Wszystkie znaczące zalety, bez górnej granicy, ale bez wypełniaczy: nie rozbijaj jednej korzyści na kilka punktów i nie rób osobnej zalety z każdego materiału czy liczby, jeśli nic z nich nie wynika.
- Opis zalety ma najwyżej 12 słów.
- Nazwa mówi o korzyści naturalnie, nie kopiuje parametru: „Swoboda palców”, nie „Szerokie w palcach”.
- Konkretną sytuację dodaj tylko tam, gdzie pomaga, nie w każdym punkcie.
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
- Pierwsza linia obecnego tekstu to zwykle nagłówek. Linia ze znakiem ✅ to ADVANTAGE, a jej część między ** to lead. Każda inna linia to PARAGRAPH.`,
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

export const salesTask = textTask("sales", 4);
export const advantagesTask = textTask("advantages", 4);
export const ownTask = textTask("own", 4);
export const rewriteTask = textTask("rewrite", 4);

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
