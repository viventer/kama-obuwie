import type {
  PromotionColour,
  PromotionOffer,
} from "@/modules/promotions/schemas";

type Forms = readonly [one: string, few: string, many: string];

/** The Polish form of a noun for a count: 1 oferta, 2–4 oferty (but 12–14 ofert), 5 ofert. */
export function pluralForm(count: number, [one, few, many]: Forms): string {
  if (count === 1) return one;
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  return lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
}

const OFFER_FORMS: Forms = ["oferta", "oferty", "ofert"];
const ACTION_FORMS: Forms = ["akcja", "akcje", "akcji"];

/** "1 oferta", "3 oferty", "5 ofert". */
export const offerCount = (count: number): string =>
  `${count} ${pluralForm(count, OFFER_FORMS)}`;

/** "1 akcja", "3 akcje", "5 akcji". */
export const actionCount = (count: number): string =>
  `${count} ${pluralForm(count, ACTION_FORMS)}`;

/** "5,90 zł" from grosze. */
export const pln = (grosze: number): string =>
  `${(grosze / 100).toFixed(2).replace(".", ",")} zł`;

/** "21.12.2026" from "2026-12-21". */
export const polishDate = (day: string): string =>
  day.split("-").reverse().join(".");

/** "Norden TX-42, czarny, rozmiar 43", as the background action names its items. */
export const offerName = (
  colour: PromotionColour,
  offer: PromotionOffer,
): string => `${colour.model}, ${colour.colour}, rozmiar ${offer.size}`;
