import { FEMALE_NAMES, MALE_NAMES } from "../data/names";
import type { Salutation } from "../types";

/**
 * Stems of the verbs that buyers use about themselves, with the Polish letters taken off (the past tense with `ł`, so
 * `kupiłam` is `kupi` + `lam`). A closed list on purpose: a rule for every word ending in `-łem` would meet „problem”,
 * „modelem”, „stylem”, „materiałem”, „szczegółem” and „żalem”. A word that is not here counts for nothing, and the form
 * stays unknown (spec §7: when unsure, „Państwo”).
 */
const VERB_STEMS: readonly string[] = [
  "by",
  "mia",
  "mog",
  "musia",
  "chcia",
  "kupi",
  "zamowi",
  "zamawia",
  "dosta",
  "otrzyma",
  "odebra",
  "wybra",
  "wzie",
  "zapomnia",
  "zauwazy",
  "odesla",
  "wysla",
  "zaplaci",
  "zwroci",
  "zrobi",
  "przymierzy",
  "zmierzy",
  "zalozy",
  "zlozy",
  "nosi",
  "mysla",
  "prosi",
  "poprosi",
  "pisa",
  "napisa",
  "czeka",
  "widzia",
  "sprawdzi",
  "pomyli",
  "zamierza",
  "probowa",
  "rozpakowa",
  "otworzy",
  "zglosi",
  "zdecydowa",
  "spodziewa",
  "dzwoni",
  "zadzwoni",
  "kontaktowa",
  "reklamowa",
  "odstapi",
  "odda",
  "przeczyta",
  "zapyta",
];

/** After „jestem”, e.g. „jestem zadowolona” and „jestem zadowolony”. */
const ADJECTIVE_STEMS: readonly string[] = [
  "zadowolon",
  "zdziwion",
  "zaskoczon",
  "rozczarowan",
  "zdenerwowan",
  "zaniepokojon",
  "oburzon",
  "przekonan",
  "zainteresowan",
  "wdzieczn",
  "zmeczon",
  "pewn",
  "zl",
  "wsciekl",
];

type Gender = "FEMALE" | "MALE";

const fold = (word: string): string =>
  word.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "");

/** One letter more, less or different. */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let edits = 0;
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (a.length < b.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** A typo in a long stem is forgiven, in a short one it would match another word. */
const isKnownStem = (stem: string): boolean =>
  VERB_STEMS.includes(stem) ||
  (stem.length >= 5 &&
    VERB_STEMS.some(
      (known) => known.length >= 5 && withinOneEdit(stem, known),
    ));

/** Text between quotation marks and quoted lines is somebody else's or ours: it says nothing about the writer. */
function ownWords(text: string): string {
  return text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith(">"))
    .join("\n")
    .replace(/„[^”]*”/g, " ")
    .replace(/"[^"]*"/g, " ")
    .replace(/«[^»]*»/g, " ")
    .replace(/“[^”]*”/g, " ");
}

type Hit = { gender: Gender; word: string };

function formsIn(text: string): Hit[] {
  const words = ownWords(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => ({ word, folded: fold(word) }));
  const hits: Hit[] = [];
  for (const [index, { word, folded }] of words.entries()) {
    const verb = /^(.+?)(lam|labym|lem|lbym)$/.exec(folded);
    if (verb && isKnownStem(verb[1]))
      hits.push({
        gender: verb[2] === "lam" || verb[2] === "labym" ? "FEMALE" : "MALE",
        word,
      });
    if (folded !== "jestem") continue;
    // „jestem bardzo zadowolona”: the adjective comes next or after one more word.
    for (const next of words.slice(index + 1, index + 3)) {
      const adjective = ADJECTIVE_STEMS.find(
        (stem) => next.folded === `${stem}a` || next.folded === `${stem}y`,
      );
      if (!adjective) continue;
      hits.push({
        gender: next.folded.endsWith("a") ? "FEMALE" : "MALE",
        word: `${word} ${next.word}`,
      });
      break;
    }
  }
  return hits;
}

/**
 * How to address the buyer (spec §7, K7): (1) from the way they write about themselves, (2) from the first name in the
 * order, when it is in data/names.ts, (3) "Państwo". Pure. Never from the login. `buyerMessages` are the buyer's own
 * messages and nothing else: our texts and the entries of Allegro say nothing about them. When the messages hold both
 * forms (two people write), the order name is not used either.
 */
export function salutationOf(
  buyerMessages: string[],
  buyerFirstName: string | null,
): Salutation {
  const hits = buyerMessages.flatMap(formsIn);
  const female = hits.find(({ gender }) => gender === "FEMALE");
  const male = hits.find(({ gender }) => gender === "MALE");
  if (female && male)
    return {
      form: "PANSTWO",
      source: "DEFAULT",
      explanation: "w rozmowie są obie formy, więc Państwo",
    };
  const hit = female ?? male;
  if (hit)
    return {
      form: hit.gender === "FEMALE" ? "PANI" : "PAN",
      source: "TEXT",
      explanation: `z treści: „${hit.word}”`,
    };

  const name = buyerFirstName?.trim().split(/\s+/)[0] ?? "";
  if (!name)
    return {
      form: "PANSTWO",
      source: "DEFAULT",
      explanation: "brak formy w treści i brak imienia w zamówieniu",
    };
  const known = name.toLowerCase();
  const form = FEMALE_NAMES.has(known)
    ? "PANI"
    : MALE_NAMES.has(known)
      ? "PAN"
      : null;
  return form
    ? {
        form,
        source: "ORDER_NAME",
        explanation: `z imienia w zamówieniu: ${name} (właściciel konta)`,
      }
    : {
        form: "PANSTWO",
        source: "DEFAULT",
        explanation:
          "brak formy w treści, imienia z zamówienia nie ma na liście",
      };
}
