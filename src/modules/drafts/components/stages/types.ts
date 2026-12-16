import type { StageUpdate } from "@/modules/drafts/hooks/useDraftCard";
import type { CardStage, ProductDraftWithId } from "@/modules/drafts/schemas";
import type {
  StageContext,
  StageField,
  StageProblem,
} from "@/modules/drafts/stages";
import type {
  AiState,
  CategoryParameters,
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
  addPhotos(photos: DraftPhotoView[]): void;
  /** The whole stage is read only. */
  disabled: boolean;
  /** The correction of one field after a publication: only it can be changed. Ask `isFieldDisabled`. */
  only: StageField | null;
  /** What the stage lacks. The element of a field has `data-field` with the same id. */
  problems: StageProblem[];
  /** The state of the AI fields when the page was read. Null when there are none (`proposalKeys.ts`). */
  ai: AiState | null;
};
