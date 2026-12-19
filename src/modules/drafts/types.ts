/** What the pages read and the actions answer. Types only. */
import type {
  AllegroProductParameter,
  AllegroShoeColors,
  CategoryWithId,
  SizingTableWithId,
} from "@/modules/catalog/schemas";
import type { SavedWithWarnings } from "@/modules/offers/action-schemas";
import type { ActionResult } from "@/server/action";
import type { AiProposalsResponse } from "@/server/ai/types";
import type {
  ActionItem,
  ActionSummary,
  Person,
} from "@/server/background-actions/types";
import type {
  ChangeIdentity,
  JoinModel,
  Lock,
  PostponeColor,
  PublishDraft,
  SaveDraftStage,
  SaveFix,
  SetStageDone,
} from "./action-schemas";
import type { ExistingModel } from "./modelKey";
import type {
  DraftPhotoWithId,
  PhotoImportWithId,
  ProductDraftWithId,
} from "./schemas";
import type { SimilarTitles } from "./similarTitles";

/** own: this person holds the lock, in this or another window. Null: nobody edits. */
export type LockState =
  | { kind: "own" }
  | { kind: "other"; person: Person }
  | null;

/**
 * Fields the server works out. The card takes them after every save. `responsibleProducer`: "Gotowe" in Dane podstawowe
 * fills an empty one.
 */
export type SavedDraft = Pick<
  ProductDraftWithId,
  | "revision"
  | "doneStages"
  | "colorsToCheck"
  | "descriptionBasis"
  | "responsibleProducer"
>;

export type DraftPhotoView = DraftPhotoWithId & {
  /**
   * Signed addresses, the same for an hour. Null while the file is not uploaded. The thumbnail is always of the uploaded
   * file, so a changed photo is seen only in `url`.
   */
  thumbUrl: string | null;
  /** The version in use, full size. */
  url: string | null;
};

export type OptionList = Array<{ id: string; name: string }>;

/** Null: Allegro did not answer. The card shows it with "Spróbuj ponownie", and the rest of it works. */
export type DraftCardLists = {
  sizingTables: SizingTableWithId[];
  categories: CategoryWithId[];
  producers: OptionList | null;
  saleTerms: {
    shippingRates: OptionList;
    returnPolicies: OptionList;
    impliedWarranties: OptionList;
    warranties: OptionList;
  } | null;
};

/** Allegro parameters of one category of the shop, without `allegroParametersToSkip`. */
export type CategoryParameters = {
  categoryId: string;
  parameters: AllegroProductParameter[] | null;
};

/** The publication the draft remembers. Progress comes from F9, existing offers from `offers.allegroOffersIds`. */
export type DraftPublicationView = {
  /** Null when F9 does not keep it any more (7 days) or somebody resolved it: then "Wznów publikację". */
  action: ActionSummary | null;
  /** Also of a resolved action: "Wymaga sprawdzenia" still means that the offer can exist (`publicationState`). */
  items: ActionItem[];
  /** Offers that exist. From the first one on only the wrong field can be changed. */
  publishedOffers: number;
  /** Sizes in stock without an offer. */
  missingOffers: Array<{ colorId: string; size: string }>;
};

export type DraftCardData = {
  draft: ProductDraftWithId;
  /** Every photo of the draft, also removed ones, because "Cofnij" brings them back. */
  photos: DraftPhotoView[];
  lock: LockState;
  lists: DraftCardLists;
  parameters: CategoryParameters | null;
  publication: DraftPublicationView | null;
};

export type DraftListItem = {
  draft: ProductDraftWithId;
  /** The first photo of each color. */
  thumbUrls: Array<string | null>;
  lock: LockState;
  publication: DraftPublicationView | null;
};

export type DraftListData = {
  drafts: DraftListItem[];
  imports: Array<{
    import: PhotoImportWithId;
    author: Person;
    lock: LockState;
    photoCount: number;
  }>;
};

export type ImportData = {
  import: PhotoImportWithId;
  photos: DraftPhotoView[];
  lock: LockState;
  colors: AllegroShoeColors;
};

export type ApproveImportResult = {
  /** New drafts and drafts that got a color, to open in the card. */
  draftIds: string[];
  /** Null when every model was approved, so the import is gone. */
  import: PhotoImportWithId | null;
};

/** The address and the headers of a signed upload. The browser has to send exactly these headers. */
export type UploadTarget = { url: string; headers: Record<string, string> };

export type PhotoUpload = {
  photoId: string;
  /** Null for a photo that was confirmed before: nothing to send. */
  file: UploadTarget | null;
  thumb: UploadTarget | null;
};

export type AiState = Pick<AiProposalsResponse, "limits"> & {
  /** By subject key, see `proposalKeys.ts`. */
  proposals: Record<string, AiProposalsResponse["proposals"][number]>;
};

/** What the card calls on the server. The test page gives its own, so the fixtures never reach a database. */
export type DraftCardActions = {
  saveStage(input: SaveDraftStage): Promise<ActionResult<SavedDraft>>;
  setStageDone(input: SetStageDone): Promise<ActionResult<SavedDraft>>;
  saveFix(
    input: SaveFix,
  ): Promise<ActionResult<SavedDraft & SavedWithWarnings>>;
  /** "Odrzuć zmianę": photos replaced in the correction go back. The rest was never sent. */
  discardFix(input: Lock): Promise<ActionResult<void>>;
  postponeColor(
    input: PostponeColor,
  ): Promise<ActionResult<SavedDraft & { newDraftId: string }>>;
  changeIdentity(input: ChangeIdentity): Promise<ActionResult<SavedDraft>>;
  /** The draft the card opens next: the target draft, or this one when it joined a product. */
  joinModel(
    input: JoinModel,
  ): Promise<ActionResult<SavedDraft & { draftId: string }>>;
  /** Models with this brand and code, for the suggestion to join in Dane podstawowe. */
  findExistingModels(input: {
    brand: string;
    manufacturerCode: string;
  }): Promise<ActionResult<ExistingModel[]>>;
  publishDraft(
    input: PublishDraft,
  ): Promise<ActionResult<SavedDraft & SavedWithWarnings>>;
  lock(input: Lock): Promise<ActionResult<LockState>>;
  unlock(input: Lock): Promise<ActionResult<void>>;
  loadParameters(input: {
    categoryId: string;
  }): Promise<ActionResult<CategoryParameters>>;
  /** Titles of similar models to copy in the stage Tytuł (F3 spec §3a). */
  findSimilarTitles(input: {
    draftId: string;
  }): Promise<ActionResult<SimilarTitles>>;
};
