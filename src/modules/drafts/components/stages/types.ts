import type { JoinModel } from "@/modules/drafts/action-schemas";
import type {
  RunOperation,
  StageUpdate,
} from "@/modules/drafts/hooks/useDraftCard";
import type { CardStage, ProductDraftWithId } from "@/modules/drafts/schemas";
import type {
  FixScope,
  StageContext,
  StageField,
  StageProblem,
} from "@/modules/drafts/stages";
import type {
  AiState,
  CategoryParameters,
  DraftCardActions,
  DraftCardLists,
  DraftPhotoView,
} from "@/modules/drafts/types";

/** The props of every stage, and of every place for AI in it. */
export type StageProps<S extends CardStage> = {
  /** With the changes that are not saved yet. */
  draft: ProductDraftWithId;
  /** By id, with the removed ones. */
  photos: Record<string, DraftPhotoView>;
  context: StageContext;
  lists: DraftCardLists;
  /** Of the chosen category. Null while they load or when nothing is chosen; `parameters: null`: Allegro is silent. */
  parameters: CategoryParameters | null;
  reloadParameters(): void;
  /**
   * Shows the change at once and saves it after a pause. The promise ends when it is saved (true) or refused (false),
   * so an accepted AI proposal can wait for it. `flush` saves now, without the pause.
   */
  save(update: StageUpdate<S>): Promise<boolean>;
  flush(): Promise<boolean>;
  /**
   * "Odłóż kolor" and "Wystaw" change the revision too, so they go through here:
   * `run("publish:" + actionId, (basis) => actions.publishDraft({ ...basis, draftId: draft.id, actionId }))`.
   */
  run: RunOperation;
  actions: Pick<
    DraftCardActions,
    "postponeColor" | "publishDraft" | "findSimilarTitles"
  >;
  /**
   * "Dołącz jako nowy kolor" in Dane podstawowe, after the changes that wait are saved. The message of a refusal, or null
   * when it worked: the card then opens the model that got the colors.
   */
  joinModel(target: JoinModel["target"]): Promise<string | null>;
  /** Photos given back by an upload, a replacement or another action. They show at once. */
  updatePhotos(photos: DraftPhotoView[]): void;
  /**
   * A sentence next to "Gotowe", e.g. "Niezaakceptowane propozycje (2) nie zostaną zapisane.", or null. It stops
   * nothing. The last call wins, so one component of a stage sets it. The function stays the same between renders.
   */
  setHint(text: string | null): void;
  /** Opens another stage, with `field` at that field. */
  openStage(stage: CardStage, field?: StageField): void;
  /**
   * After "Wystaw" started the publication: the address of the next open model, once everything of this window is
   * saved, or null when the card stays to show the result.
   */
  nextPage(): Promise<string | null>;
  /** The whole stage is read only. */
  disabled: boolean;
  /** The correction after a publication: what can be changed. Ask `isFieldDisabled`, which knows `disabled` too. */
  only: FixScope | null;
  /** What the stage lacks. The element of a field has `data-field` with the same id. */
  problems: StageProblem[];
  /** The state of the AI fields when the page was read. Null when there are none (`proposalKeys.ts`). */
  ai: AiState | null;
  /**
   * Whether the proposal of a description section waits for "Akceptuj", so the missing text of the section says so. The
   * card keeps the last report after the stage is left. The function stays the same between renders.
   */
  reportProposed(sectionId: string, isProposed: boolean): void;
};
