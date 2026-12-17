import {
  descriptionQuestionsSubjectKey,
  descriptionSubjectKey,
} from "./descriptionProposal";
import { parametersSubjectKey } from "./parametersProposal";
import { photoSubjectKey, scenesSubjectKey } from "./photoProposal";
import type { ProductDraftWithId } from "./schemas";
import { inheritsModel } from "./stages";
import { titleSubjectKey } from "./titlesProposal";

/**
 * The AI fields of a card, as subject keys of F0 (`[A-Za-z0-9_-]{1,200}`). F2–F5 add their functions here, and the
 * page of the card reads the state of every key once. A section added later is not in that read: its state is "Brak".
 */
const SOURCES: Array<(draft: ProductDraftWithId) => string[]> = [
  // F2. A category chosen later is read by the stage.
  (draft) =>
    draft.categoryId && !inheritsModel(draft)
      ? [parametersSubjectKey(draft.id, draft.categoryId)]
      : [],
  ({ id, colors }) => colors.map((color) => titleSubjectKey(id, color.id)),
  // F4. A new color of a published model has no AI in Opis.
  (draft) =>
    inheritsModel(draft)
      ? []
      : [
          ...draft.description
            .filter(({ kind }) => kind === "text")
            .map((section) => descriptionSubjectKey(draft.id, section.id)),
          descriptionQuestionsSubjectKey(draft.id),
        ],
  // F5: both kinds of every color, and the scenes shared by the colors.
  ({ id, colors }) => [
    ...colors.flatMap((color) => [
      photoSubjectKey(id, color.id, "thumb"),
      photoSubjectKey(id, color.id, "use"),
    ]),
    scenesSubjectKey(id),
  ],
];

export const proposalKeysOf = (draft: ProductDraftWithId): string[] =>
  SOURCES.flatMap((keysOf) => keysOf(draft));
