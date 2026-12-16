import "server-only";

import { getColorVariantName } from "@/modules/catalog/colorVariants";
import { allegroParametersToSkip } from "@/modules/catalog/constants";
import {
  getCategory,
  getProduct,
  getSizingTable,
} from "@/modules/catalog/server/queries";
import { findSimilarProducts, getOffer } from "@/modules/offers/server/queries";
import {
  getProposalVersion,
  markProposalAccepted,
  requestProposal,
} from "@/server/ai/service";
import { defineAiTask } from "@/server/ai/task";
import type { RequestProposalResult } from "@/server/ai/types";
import { untrusted } from "@/server/ai/untrusted";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { hasValue } from "../parameters";
import type { DraftColor, ProductDraft } from "../schemas";
import {
  type AcceptTitleInput,
  type GenerateTitlesInput,
  hasBrand,
  isPopularColor,
  selectTitlePhotos,
  type TitlesInput,
  TitlesVersionSchema,
  titleLengths,
  titleSubjectKey,
  titlesOutput,
} from "../titlesProposal";
import { requireLock } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { readDraft, readPhotos } from "./store";

/** Rules the owner changes (F12): style, words, examples. Nothing here may repeat or soften a fixed rule. */
export const TITLES_RULES = `
- Budowa: RODZAJ BUTA I DLA KOGO wielkimi literami (2–4 słowa, np. „KAPCIE MĘSKIE”), potem inne nazwy tego buta, potem cechy, na końcu okazja, pora roku albo styl. Reszta tytułu zwykłymi literami, każde słowo może zaczynać się wielką.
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
- Podaj 5 różnych tytułów, od najlepszego.
- Długość liczysz w znakach razem ze spacjami. Granice są w danych. Policz znaki każdego tytułu, zanim go podasz: za krótki uzupełnij pasującym słowem, w za długim zamień albo usuń słowo. Celuj tuż poniżej górnej granicy. Tytuł poza granicami jest bezużyteczny.
- Tylko litery polskiego alfabetu i spacje, w razie potrzeby łącznik. Bez cyfr, rozmiarów, cen, kodów, emotikonów i znaków ozdobnych.
- Bez haseł reklamowych: tanio, okazja, nowość, promocja, wyprzedaż, rabat, gratis, hit i podobnych.
- Materiał, ocieplenie, wodoodporność, właściwości zdrowotne, ortopedyczne i antypoślizgowe oraz polskie pochodzenie podajesz tylko wtedy, gdy są w danych buta, w tytule wzorcowym albo w poleceniu użytkownika. Nigdy na podstawie zdjęcia ani podobnych tytułów. Wartość „nie” albo „brak” znaczy, że but tej cechy nie ma.
- „Skóra ekologiczna” to nie skóra: nie pisz wtedy „skórzane” ani „skóra naturalna”.
- Zdjęcie służy tylko do rozpoznania fasonu.
- Podobne tytuły są wzorem stylu i słów. Opisują inne buty, więc nie przenoś z nich cech, marek ani kolorów.
- Marki i koloru używasz tak, jak mówią dane. Innych marek nie podajesz nigdy.`.trim();

export const titlesTask = defineAiTask({
  id: "F3.titles",
  feature: "F3",
  version: 1,
  model: "titles",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  // The models think before they answer.
  maxOutputTokens: 4000,
  system: `${TITLES_FIXED}\n\nZasady sklepu:\n${TITLES_RULES}`,
  build: (input: TitlesInput) => ({
    prompt: [
      "Przygotuj tytuły dla tego buta.",
      `Długość każdego tytułu: od ${input.minLength} do ${input.maxLength} znaków, najlepiej ${input.maxLength - 2}–${input.maxLength}.`,
      untrusted(
        "But",
        [
          `Kategoria: ${input.category}`,
          `Marka: ${input.brand}`,
          `Kolor: ${input.color}`,
          ...input.facts.map(({ name, value }) => `${name}: ${value}`),
        ].join("\n"),
      ),
      input.mentionBrand
        ? "Marka: możesz ją podać, bo mają ją podobne tytuły."
        : "Marka: nie podawaj jej w żadnym tytule.",
      input.mentionColor
        ? "Kolor: kupujący często go szukają, więc podaj go co najmniej w jednym tytule, w formie pasującej do nazwy buta."
        : "Kolor: nie podawaj go w żadnym tytule, inne słowo da więcej.",
      ...(input.patternTitle === null
        ? []
        : [
            untrusted("Tytuł innego koloru tego modelu", input.patternTitle),
            `Pierwszy tytuł to ten sam tytuł, zmieniony tylko tam, gdzie trzeba: ${
              input.mentionColor
                ? "jeśli jest w nim nazwa koloru, zamień ją na kolor tego buta, a jeśli jej nie ma, zostaw tytuł bez zmian."
                : "jeśli jest w nim nazwa koloru, wstaw w to miejsce inne pasujące słowo, a jeśli jej nie ma, zostaw tytuł bez zmian."
            } Pozostałe tytuły używają innych słów niż on.`,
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

/** Takes or extends the lock, so it goes before the read. */
async function readColor(actor: Actor, draftId: string, colorId: string) {
  await requireLock(actor, draftId);
  const draft = await readDraft(draftId);
  if (!draft)
    throw new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");
  const color = draft.colors.find(({ id }) => id === colorId);
  if (!color) throw new AppError("INVALID", "Tego koloru nie ma już w modelu.");
  return { draft, color };
}

/** Each value of a multiple choice on its own: "naturalna" next to "ekologiczna" is not fake leather. */
function factsOf({ parameters, features }: ProductDraft): TitlesInput["facts"] {
  const filled = [
    ...Object.entries(parameters.required),
    ...Object.entries(parameters.optional),
  ];
  return [
    ...filled.flatMap(([name, value]) =>
      !hasValue(value) || allegroParametersToSkip.includes(name)
        ? []
        : [value].flat().map((item) => ({
            name,
            value:
              typeof item === "boolean" ? (item ? "tak" : "nie") : String(item),
          })),
    ),
    ...features.map((value) => ({ name: "Cechy", value })),
  ];
}

const firstTitle = (colors: DraftColor[]): string | null =>
  colors.map(({ title }) => title.trim()).find(Boolean) ?? null;

/** The title of the offer of the first color of a published model. */
async function offerTitle(
  actor: Actor,
  productId: string,
): Promise<string | null> {
  const product = await getProduct(actor, productId);
  if (!product) return null;
  const offersIds = product.offersIds ?? {};
  // The map has no order of its own, the colors of the product have. An old product has a list instead of a map.
  const [offerId] = [
    ...(product.colorVariants ?? []).flatMap(
      (variant) => offersIds[getColorVariantName(variant)] ?? [],
    ),
    ...Object.values(offersIds),
  ];
  if (typeof offerId !== "string") return null;
  return (await getOffer(actor, offerId))?.title?.trim() || null;
}

/** The title the new one follows: of the model the color joins or waits for, else of another color of this draft. */
async function patternTitleOf(
  actor: Actor,
  { addsColorTo, waitsForDraft, colors }: ProductDraft,
  colorId: string,
): Promise<string | null> {
  const ofModel = addsColorTo
    ? await offerTitle(actor, addsColorTo)
    : waitsForDraft
      ? firstTitle((await readDraft(waitsForDraft))?.colors ?? [])
      : null;
  return ofModel ?? firstTitle(colors.filter(({ id }) => id !== colorId));
}

/**
 * Asks for titles of one color. The input is built here from the saved draft, so the card saves first. Refuses without
 * a category, without the lock and once the model is published or being published.
 */
export async function generateTitles(
  actor: Actor,
  { draftId, colorId, fix }: GenerateTitlesInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const { draft, color } = await readColor(actor, draftId, colorId);
  await requireNotPublished(draft, "INVALID");
  const category = draft.categoryId
    ? await getCategory(actor, draft.categoryId)
    : null;
  if (!draft.categoryId || !category)
    throw new AppError(
      "INVALID",
      "Wybierz najpierw kategorię w etapie Parametry.",
    );

  const { sizingTableId } = draft.basics;
  const [similar, patternTitle, sizingTable, photos] = await Promise.all([
    findSimilarProducts(actor, {
      categoryId: draft.categoryId,
      brand: draft.brand,
    }),
    patternTitleOf(actor, draft, color.id),
    sizingTableId ? getSizingTable(actor, sizingTableId) : null,
    readPhotos(color.photoIds),
  ]);
  const similarTitles = [...new Set(similar.map(({ title }) => title))];

  const input: TitlesInput = {
    category: category.name,
    brand: draft.brand,
    mentionBrand: similarTitles.some((title) => hasBrand(title, draft.brand)),
    color: color.color,
    mentionColor: isPopularColor(color.color),
    facts: factsOf(draft),
    patternTitle,
    similarTitles,
    ...titleLengths(sizingTable, { isFix: Boolean(fix) }),
    instruction: fix?.instruction ?? null,
    images: selectTitlePhotos(color, photos),
  };
  return requestProposal(
    actor,
    titlesTask,
    titleSubjectKey(draft.id, color.id),
    input,
    fix,
  );
}

/**
 * Marks the version `n` as accepted, after the card saved the chosen title. Writes no title. `edited`: the saved title
 * is none of the version. Can be repeated with the same or another version.
 */
export async function acceptTitle(
  actor: Actor,
  { draftId, colorId, n }: AcceptTitleInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const { color } = await readColor(actor, draftId, colorId);
  const subjectKey = titleSubjectKey(draftId, colorId);
  const { output } = await getProposalVersion(actor, subjectKey, n);
  const { titles } = TitlesVersionSchema.parse(output);
  await markProposalAccepted(actor, subjectKey, n, {
    edited: !titles.includes(color.title),
  });
}
