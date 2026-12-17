import {
  aiPhotoId,
  type PhotoFormat,
  type PhotoKind,
  PhotoProposalOutputSchema,
  type PhotoRequest,
  photoSubjectKey,
} from "@/modules/drafts/photoProposal";
import { isFieldDisabled } from "@/modules/drafts/stages";
import type { AiProposalView, AiVersionView } from "@/server/ai/types";
import type { StageProps } from "../types";

/** Pure rules of the AI photos on the card: what the window holds, what waits for acceptance. */

export const KIND_LABELS: Record<PhotoKind, string> = {
  thumb: "Miniaturka",
  use: "Zdjęcie w użyciu",
};

/** Keys with a generation, a suggestion or an acceptance in this tab: the state from the page read is older. */
export const changedHere = new Set<string>();

export const emptyView = (subjectKey: string): AiProposalView => ({
  subjectKey,
  state: "NONE",
  versions: [],
  current: null,
  accepted: null,
  instruction: null,
});

/** AI photos exist only for a color that can be changed, and not in the correction after a publication. */
export const isAiAvailable = (
  props: Pick<StageProps<"photos">, "ai" | "disabled" | "only">,
  colorId: string,
): boolean =>
  props.ai !== null &&
  props.only === null &&
  !isFieldDisabled(props, `photos:${colorId}`);

/** The first two parts of `aiPhotoId` come from the key alone. */
const keyPrefix = (subjectKey: string): string =>
  `${aiPhotoId(subjectKey, { n: 1, createdAt: "" }).split("-", 2).join("-")}-`;

/** Which kind of the color the photo was accepted as. Null for any other photo, also for "Wgraj gotowe". */
export const acceptedKindOf = (
  draftId: string,
  colorId: string,
  photoId: string,
): PhotoKind | null =>
  (["thumb", "use"] as const).find((kind) =>
    photoId.startsWith(keyPrefix(photoSubjectKey(draftId, colorId, kind))),
  ) ?? null;

export const isInColor = (
  subjectKey: string,
  version: AiVersionView,
  photoIds: string[],
): boolean => photoIds.includes(aiPhotoId(subjectKey, version));

/**
 * A proposal that waits for a person: none of its versions is in the color, or a version was made after the one in the
 * color was chosen.
 */
export function isPending(
  subjectKey: string,
  {
    versions,
    accepted,
  }: { versions: AiVersionView[]; accepted: AiProposalView["accepted"] },
  photoIds: string[],
): boolean {
  const chosen = versions.filter((version) =>
    isInColor(subjectKey, version, photoIds),
  );
  if (chosen.length === 0) return versions.length > 0;
  const acceptedAt = chosen.some(({ n }) => n === accepted?.n)
    ? accepted?.at
    : undefined;
  const decidedAt = [...chosen.map(({ createdAt }) => createdAt), acceptedAt]
    .filter((at) => at !== undefined)
    .sort()
    .at(-1);
  return versions.some(({ createdAt }) => createdAt > (decidedAt ?? ""));
}

/** What a person changed in the window of a color. Absent: from the shown version, else the default. */
export type Choice = {
  photoIds?: string[];
  scene?: string;
  format?: PhotoFormat;
  sameShot?: boolean;
};

export const versionRequest = (
  version: AiVersionView | null | undefined,
): PhotoRequest | null =>
  PhotoProposalOutputSchema.safeParse(version?.output).data ?? null;

export type WindowData = {
  request: PhotoRequest;
  /** Why "Generuj" is off, or null. */
  missing: string | null;
  sameShot: boolean;
};

/** The fields of the window of one kind, and the request they make. */
export function windowData({
  kind,
  choice,
  shown,
  shoe,
  defaultShoe,
  usable,
  base,
}: {
  kind: PhotoKind;
  choice: Choice;
  /** The request of the shown version. */
  shown: PhotoRequest | null;
  /** Typed for the model. */
  shoe: string | undefined;
  defaultShoe: string;
  /** Ids of the photos that can be chosen. */
  usable: string[];
  /** For "To samo ujęcie". */
  base: { photoId: string; format: PhotoFormat } | null;
}): WindowData {
  const isUse = kind === "use";
  const sameShot =
    isUse &&
    base !== null &&
    (choice.sameShot ?? (shown ? shown.basePhotoId !== null : true));
  const photoIds = (choice.photoIds ?? shown?.photoIds ?? []).filter((id) =>
    usable.includes(id),
  );
  const request: PhotoRequest = {
    photoIds,
    shoe: shoe ?? shown?.shoe ?? defaultShoe,
    scene: isUse && !sameShot ? (choice.scene ?? shown?.scene ?? "") : "",
    format: !isUse
      ? "square"
      : sameShot && base
        ? base.format
        : (choice.format ?? shown?.format ?? "square"),
    basePhotoId: sameShot && base ? base.photoId : null,
  };
  const missing =
    photoIds.length === 0
      ? "Zaznacz zdjęcia buta."
      : request.shoe.trim() === ""
        ? "Wpisz, jakie to buty."
        : isUse && !sameShot && request.scene.trim() === ""
          ? "Opisz scenę."
          : null;
  return { request, missing, sameShot };
}
