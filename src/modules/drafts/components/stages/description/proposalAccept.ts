import type { useRunAction } from "@/hooks/useRunAction";
import type { useToast } from "@/hooks/useToast";
import { acceptDescriptionsAction } from "@/modules/drafts/actions";
import { textContentOf } from "@/modules/drafts/descriptionProposal";
import type { DraftSection } from "@/modules/drafts/schemas";
import { isInheritedStage } from "@/modules/drafts/stages";
import type { StageProps } from "../types";
import { setElement } from "./sections";

/** Taking a proposed text: the save of the stage, then the accept action, with "Cofnij" (F4 spec §3). */

/** Without AI in a read only card, in a correction after a publication and in an inherited description (K18). */
export const hasDescriptionAi = ({
  ai,
  disabled,
  only,
  draft,
}: StageProps<"description">): boolean =>
  ai !== null &&
  !disabled &&
  only === null &&
  !isInheritedStage(draft, "description");

/** What a section tells the whole description. */
export type SectionReport = {
  sectionId: string;
  /** A proposal that nobody has taken is shown. */
  isProposed: boolean;
  /** Generating, being read or being accepted. */
  isBusy: boolean;
  isLimited: boolean;
  /** The chosen instruction has all it needs. */
  canGenerate: boolean;
  /** Set when "Zaakceptuj wszystkie teksty" may take it. */
  pick: { n: number; html: string } | null;
  handle: { readonly current: SectionHandle };
};

export type SectionHandle = {
  generate(): void;
  /** The version is being accepted. */
  hold(n: number): void;
  settle(n: number, isAccepted: boolean): void;
  /** "Cofnij" took the accepted text back, so the version is a proposal again. */
  restore(n: number): void;
  focus(): void;
  /** Reads the state of the field, after the automat started its generation. */
  refresh(): void;
};

export type ReportSection = (
  sectionId: string,
  report: SectionReport | null,
) => void;

/** The text of a section with the warning that a change of the text removes. */
type TextState = Pick<DraftSection, "foreignSpecificationOf"> & {
  content: string;
};

export const textStateOf = (section: DraftSection): TextState => ({
  content: textContentOf(section) ?? "",
  foreignSpecificationOf: section.foreignSpecificationOf,
});

export function withText(
  section: DraftSection,
  { content, foreignSpecificationOf }: TextState,
): DraftSection {
  const at = section.row.elementsTypes.indexOf("text");
  const next = setElement(section, at, { content });
  return foreignSpecificationOf ? { ...next, foreignSpecificationOf } : next;
}

/** A text written into a section. "Cofnij" puts `previous` back while the section still holds `expected()`. */
export type TextChange = {
  sectionId: string;
  expected(): string;
  previous: TextState;
};

type Toast = ReturnType<typeof useToast>["showToast"];
type Save = StageProps<"description">["save"];

export function offerTextUndo({
  changes,
  save,
  showToast,
  isShown,
  onRestored,
}: {
  changes: TextChange[];
  save: Save;
  showToast: Toast;
  /** False when the component that offered it is gone. */
  isShown: { readonly current: boolean };
  onRestored(sectionIds: string[]): void;
}) {
  showToast("Tekst zmieniony.", "default", undefined, {
    label: "Cofnij",
    onClick: async () => {
      // By id, so it finds the section also after it moved.
      const restored: string[] = [];
      const saved = save((current) => ({
        description: current.description.map((section) => {
          const change = changes.find(
            ({ sectionId }) => sectionId === section.id,
          );
          if (!change || textContentOf(section) !== change.expected())
            return section;
          restored.push(section.id);
          return withText(section, change.previous);
        }),
      }));
      onRestored(restored);
      if (restored.length < changes.length)
        showToast("Tekst zmienił się później, więc zostaje.");
      // The toast outlives the card, but the card is what saves.
      if (!(await saved) && !isShown.current)
        showToast("Otwórz model, żeby cofnąć zmianę tekstu.", "error");
    },
  });
}

/**
 * "Akceptuj", "Zastąp tekst" and "Zaakceptuj wszystkie teksty": one save of the stage, one "Cofnij" and one accept
 * action. Gives the ids of the accepted sections.
 */
export async function acceptProposedTexts({
  picks,
  stage,
  run,
  showToast,
  isShown,
  onRestored,
}: {
  picks: { sectionId: string; n: number; html: string }[];
  stage: StageProps<"description">;
  run: ReturnType<typeof useRunAction>;
  showToast: Toast;
  isShown: { readonly current: boolean };
  onRestored(sectionIds: string[]): void;
}): Promise<string[]> {
  const { draft, save, flush } = stage;
  const written: string[] = [];
  const changes: TextChange[] = [];
  const saving = save((current) => ({
    description: current.description.map((section) => {
      const pick = picks.find(({ sectionId }) => sectionId === section.id);
      const shown = draft.description.find(({ id }) => id === section.id);
      // Never over a text that somebody changed since the click was drawn.
      if (!pick || !shown || textContentOf(section) !== textContentOf(shown))
        return section;
      written.push(section.id);
      // Here already after an acceptance that failed. The "Cofnij" of that one has the text from before.
      if (textContentOf(section) === pick.html) return section;
      changes.push({
        sectionId: section.id,
        expected: () => pick.html,
        previous: textStateOf(section),
      });
      return withText(section, { content: pick.html });
    }),
  }));
  if (written.length === 0) return [];

  const undone = new Set<string>();
  if (changes.length > 0)
    offerTextUndo({
      changes,
      save,
      showToast,
      isShown,
      onRestored: (sectionIds) => {
        for (const id of sectionIds) undone.add(id);
        onRestored(sectionIds);
      },
    });

  // Accepted only once saved, because the server compares the saved text with the version. Another stage may be refused
  // in the same flush, so the answer is the one of this save.
  void flush();
  if (!(await saving)) return [];
  const sections = picks.filter(
    ({ sectionId }) => !undone.has(sectionId) && written.includes(sectionId),
  );
  if (sections.length === 0) return [];
  const accepted = await run(
    acceptDescriptionsAction({
      draftId: draft.id,
      sections: sections.map(({ sectionId, n }) => ({ sectionId, n })),
    }),
  );
  return accepted ? sections.map(({ sectionId }) => sectionId) : [];
}
