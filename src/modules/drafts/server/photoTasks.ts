import "server-only";

import { defineAiTask } from "@/server/ai/task";
import type { AiMessage, AiRulesField } from "@/server/ai/types";
import {
  PHOTO_SIZES,
  type PhotoFormat,
  type PhotoInput,
  ScenesAnswerSchema,
  type ScenesInput,
} from "../photoProposal";

/*
 * F5 tasks (spec §7). One `system` for the three kinds of photo, so the rules of the shoe are written once.
 */

/*
 * The initial values of the fields of the area "Zdjęcia" of "Ustawienia › Zasady AI" (F12): style, words, examples.
 * Nothing here may repeat or soften a fixed rule. Only initial values and the state of the prompt tests: in production,
 * after the first save of the area in the panel, the panel decides and a change here changes nothing.
 */

/** Lines of both fields. */
const SHARED_DEFAULT_RULES = `
- Poza naturalna i spokojna: stanie, siedzenie albo krótki krok. Bez wymuszonego układu stóp i rozmycia ruchu.
- Ubranie stonowane, dopasowane do wieku, sezonu i rodzaju buta, bez widocznych marek. Nogawki układają się naturalnie, nie zasłaniają detali i nie wyglądają na sztucznie podwinięte.
- Wiek i budowę osoby dobierasz do rozmiaru z opisu jako przybliżenie, przy zakresie rozmiarów według rozmiaru ze środka. Płci nie zgadujesz z samego koloru buta.`.trim();

/** The field "Miniaturka". */
export const THUMBNAIL_DEFAULT_RULES = `${SHARED_DEFAULT_RULES}
- Miniaturka: miękkie światło studyjne podkreślające fakturę, delikatny cień przy podłożu. Pozę dobierasz do buta: oprócz boku pokaż drugą stopą to, co pomaga go ocenić, np. bieżnik przy butach zimowych albo nosek lub obcas przy czółenkach.`;

/** The field "Zdjęcie w użyciu", also used by the proposals of scenes. */
export const IN_USE_DEFAULT_RULES = `${SHARED_DEFAULT_RULES}
- Zdjęcie w użyciu: naturalna fotografia reklamowa z codziennej sytuacji, naturalne ułożenie nóg eksponujące buty, miękkie światło, wiarygodne cienie, spokojne tło, które nie odciąga uwagi od butów.

Propozycje scen:
- Typowe, codzienne sytuacje, np. spacer po parku, droga do przedszkola, popołudnie w ogrodzie, kawa w ogródku kawiarni.
- Miejsce spokojne, bez tłumu i napisów.
- Polecana jest ta scena, która najlepiej pokazuje buty i pasuje do ich przeznaczenia.`;

/** The fields of the area "Zdjęcia" (F12 spec §4.2). Every task takes its field from here. */
const FIELDS = {
  thumbnail: {
    label: "Miniaturka",
    hint: "Poza, osoba, światło, kadr miniaturki. Białe tło i wierność buta pilnują reguły stałe.",
    default: THUMBNAIL_DEFAULT_RULES,
  },
  inUse: {
    label: "Zdjęcie w użyciu",
    hint: "Naturalność póz, osoba, ubranie, światło, nastrój i sceny, które lubimy. Także propozycje scen.",
    default: IN_USE_DEFAULT_RULES,
  },
} satisfies Record<string, AiRulesField>;

/** Fixed rules. A change needs a decision of the owner and a change of the spec. */
const PHOTOS_FIXED = `
Tworzysz jedno fotorealistyczne zdjęcie butów założonych na nogi do oferty polskiego sklepu na Allegro.
Pierwszeństwo: reguły stałe, potem polecenie poprawki od użytkownika, potem dane o bucie i scenie, na końcu zasady sklepu.

Reguły stałe:
- Wierność buta jest ważniejsza niż scena i uroda zdjęcia. Kształt, kolor, faktura i wykończenie materiału, nosek, wysokość cholewki, przeszycia, wzory, zapięcia, oznaczenia oraz podeszwa (grubość, profil, bieżnik) są takie jak na zdjęciach buta. Niczego nie dodajesz, nie usuwasz i nie upiększasz.
- Buty to prawidłowa para: lewy i prawy. Różnice między stronami (zamek, wzór, ozdoba tylko z jednej strony) zostają po właściwej stronie. Nie kopiujesz jednego boku na oba buty.
- Zdjęcie podeszwy pokazuje jej budowę i bieżnik. Nie wymuszasz pokazania podeszwy kosztem naturalnej pozy.
- Buty są na nogach osoby w wieku i rozmiarze pasującym do opisu, w naturalnej skali. Anatomia i kontakt z podłożem są wiarygodne, a perspektywa nie powiększa żadnego buta.
- Buty czyste, nowe, ostre i czytelne. Oba buty mieszczą się w kadrze, kadr żadnego nie przycina.
- Bez napisów, ramek, znaków wodnych, kolażu i dodatkowych osób.
- Żadnej sytuacji sugerującej cechy, których nie potwierdzają dane, np. butów zanurzonych w wodzie.
- Miniaturka: białe tło studyjne, bez rekwizytów, ciasny kadr kwadratowy, w którym buty zajmują większość szerokości i widać tylko tyle nóg, ile potrzeba. Przynajmniej jeden bok buta jest dobrze widoczny.
- Zdjęcie w użyciu w kwadracie: kadr od pasa w dół, bez twarzy. W pionie 2:3: cała sylwetka od głowy do podeszew z widoczną twarzą i niewielkim marginesem.
- Przy poprawce zmieniasz tylko to, o co prosi polecenie, resztę poprzedniej wersji zachowujesz, a but nadal jest taki jak na jego zdjęciach.`.trim();

const FORMATS: Record<PhotoFormat, string> = {
  square: "kwadrat 1:1, od pasa w dół, bez twarzy.",
  portrait:
    "pion 2:3, cała sylwetka od głowy do podeszew z widoczną twarzą i niewielkim marginesem.",
};

/** Which image is what. The engine adds the previous version of a correction at the end, with its own words. */
function imagesOf({ images, baseImage }: PhotoInput): string {
  const first = baseImage ? 2 : 1;
  const shoes =
    images.length === first
      ? `Obraz ${first} to zdjęcie tego buta.`
      : `Obrazy ${first}–${images.length} to zdjęcia tego samego buta; widoki rozpoznaj po treści.`;
  return baseImage
    ? `Obraz 1 to wzór ujęcia: gotowe zdjęcie innego koloru tego modelu. ${shoes}`
    : shoes;
}

// The shoe and the scene are instructions of the person (spec §7), so they go without `untrusted`.
const shoeOf = (shoe: string): string =>
  `Jakie to buty i w jakim rozmiarze (z tego dobierasz osobę): ${shoe}`;

const photoTask = {
  feature: "F5",
  version: 3,
  model: "photos",
  kind: "image",
  zeroDataRetention: false,
  timeoutMs: 180_000,
  size: ({ request }: PhotoInput) => PHOTO_SIZES[request.format],
  // The window is made again from it after a refresh (K13), and "Popraw" takes its data (K7).
  record: ({ request }: PhotoInput) => request,
} as const;

const message = (input: PhotoInput, parts: string[]): AiMessage => ({
  prompt: parts.join("\n\n"),
  images: input.images,
});

/** The rules of a photo task: one field, after the fixed rules. */
const photoRules = (key: keyof typeof FIELDS) =>
  ({
    rules: { area: "photos", fields: { [key]: FIELDS[key] } },
    system: (rules: Record<string, string>) =>
      `${PHOTOS_FIXED}\n\nZasady sklepu:\n${rules[key]}`,
  }) as const;

export const thumbnailTask = defineAiTask({
  ...photoTask,
  ...photoRules("thumbnail"),
  id: "F5.thumbnail",
  build: (input: PhotoInput) =>
    message(input, [
      "Wykonaj miniaturkę: te buty na nogach, na białym tle.",
      imagesOf(input),
      "Format: kwadrat 1:1.",
      shoeOf(input.request.shoe),
    ]),
});

export const inUseTask = defineAiTask({
  ...photoTask,
  ...photoRules("inUse"),
  id: "F5.inUse",
  build: (input: PhotoInput) =>
    message(input, [
      "Wykonaj zdjęcie w użyciu: te buty na nogach w codziennej scenie.",
      imagesOf(input),
      `Format: ${FORMATS[input.request.format]}`,
      shoeOf(input.request.shoe),
      `Miejsce i poza na zdjęciu: ${input.request.scene}`,
    ]),
});

export const sameShotTask = defineAiTask({
  ...photoTask,
  ...photoRules("inUse"),
  id: "F5.sameShot",
  build: (input: PhotoInput) =>
    message(input, [
      "Wykonaj to samo ujęcie dla innego koloru tego modelu: z obrazu 1 weź wszystko poza butami i podmień tylko buty.",
      imagesOf(input),
      "Z wzoru zachowaj osobę, twarz (jeśli ją widać), sylwetkę, ubranie, pozę, układ nóg, scenę, kadr, perspektywę i światło. Kolor butów, przeszyć, podeszwy i dodatków bierzesz z ich zdjęć, nie z wzoru, i nie przenosisz go na ubranie ani otoczenie.",
      `Format: ${FORMATS[input.request.format]}`,
      shoeOf(input.request.shoe),
    ]),
});

/** Fixed rules. A change needs a decision of the owner and a change of the spec. */
const SCENES_FIXED = `
Proponujesz sceny do zdjęcia butów na nogach dla polskiego sklepu. Piszesz wyłącznie po polsku.
Pierwszeństwo: reguły stałe, potem polecenie poprawki od użytkownika, potem zasady sklepu. Porę roku podaną w poleceniu poprawki przyjmujesz zamiast ustalonej przez siebie.

Reguły stałe:
- Podaj 2 albo 3 różne sceny. recommended to pozycja polecanej na liście, liczona od 0.
- Każda scena to jedno zdanie do 200 znaków z miejscem i pozą.
- Scena podaje tylko miejsce, pozę i porę roku. Wskazówki o ubraniu, osobie, świetle i pokazaniu butów dotyczą zdjęcia, nie opisu sceny.
- Scena pasuje do rodzaju buta i osoby wynikającej z opisu.
- Porę roku ustalasz najpierw z buta, z opisu i zdjęć: ocieplenie, futerko czy gruby, zimowy bieżnik to zima, sandały i klapki to lato. But na kilka pór roku pokazujesz w porze dzisiejszej albo najbliższej nadchodzącej, w której się go nosi, bo oferta wchodzi do sprzedaży teraz.
- Gdy pasują dwie pory roku (np. pod koniec października jesień i zima), rozdzielasz je między sceny. Polecana jest w porze, która pasuje lepiej.
- Każda scena nazywa swoją porę roku wprost (np. jesienny, zimowy, śnieżny, letni).
- Żadnej sceny sugerującej cechy, których nie potwierdza opis, np. stania w wodzie.`.trim();

export const scenesTask = defineAiTask({
  id: "F5.scenes",
  feature: "F5",
  version: 4,
  model: "photoScenes",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  maxOutputTokens: 2000,
  // The proposals of scenes follow the field "Zdjęcie w użyciu", which says what scenes we like (F12 spec §4.2).
  rules: { area: "photos", fields: { inUse: FIELDS.inUse } },
  system: (rules) => `${SCENES_FIXED}\n\nZasady sklepu:\n${rules.inUse}`,
  build: ({ shoe, images, today }: ScenesInput) => ({
    prompt: [
      "Zaproponuj sceny do zdjęcia tych butów. Załączone obrazy to ich zdjęcia.",
      shoeOf(shoe),
      `Dzisiaj jest ${today}.`,
    ].join("\n\n"),
    images,
  }),
  output: () => ScenesAnswerSchema,
  check: ({ scenes, recommended }) =>
    recommended >= 0 && recommended < scenes.length
      ? null
      : "Polecana scena spoza listy.",
});
