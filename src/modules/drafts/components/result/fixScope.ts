import { variantName } from "@/modules/drafts/colors";
import { publicationState } from "@/modules/drafts/publicationState";
import type { ProductDraft } from "@/modules/drafts/schemas";
import type { FixScope } from "@/modules/drafts/stages";
import type { DraftCardData } from "@/modules/drafts/types";

/** `?fix=` of "Popraw". Offers know nothing of drafts, so they name a color by the id of its offer. */
export function fixScopeOf(
  fix: string,
  { publication }: Pick<ProductDraft, "publication">,
): FixScope {
  const [, kind, id] = /^(title|photos):(.+)$/.exec(fix) ?? [];
  const color = Object.entries(publication?.offers ?? {}).find(
    ([, { offerId }]) => offerId === id,
  );
  // An unknown field matches nothing, so everything stays read only.
  return (color ? `${kind}:${color[0]}` : fix) as FixScope;
}

/** While nothing was made, "Popraw" opens the whole card: "Zapisz poprawkę" makes the documents again. */
export function openScope(
  only: FixScope | null,
  { publication }: Pick<DraftCardData, "publication">,
): FixScope | null {
  if (!only || !publication) return null;
  return publicationState(publication) === null ? "all" : only;
}

/** The refusal of the service that this correction is about. */
export function refusalOf(
  only: FixScope,
  { draft, publication }: Pick<DraftCardData, "draft" | "publication">,
): string | undefined {
  return publication?.items.find(({ state, fix }) => {
    const field = new URLSearchParams(fix?.href.split("?")[1]).get("fix");
    return state === "data_error" && field && fixScopeOf(field, draft) === only;
  })?.reason;
}

/** "Popraw …". */
export function fixedThing(only: FixScope, { colors }: ProductDraft): string {
  const [kind, id] = only.split(":");
  const color = colors.find((item) => item.id === id);
  const ofColor = color ? ` koloru ${variantName(color)}` : "";
  switch (kind) {
    case "title":
      return `tytuł${ofColor}`;
    case "photos":
      return `zdjęcia${ofColor}`;
    case "categoryId":
      return "kategorię albo parametry";
    case "responsibleProducer":
      return "producenta";
    case "description":
      return "opis";
    case "sizingTableId":
      return "tabelę rozmiarów";
    default:
      return "błędne pole";
  }
}

/** Offers that work get these too, because every color has the same. */
export const isShared = (only: FixScope): boolean =>
  !/^(title|photos):/.test(only);
