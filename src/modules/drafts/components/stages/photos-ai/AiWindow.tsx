"use client";

import { Check } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import AiProposalBar from "@/modules/ai/components/AiProposalBar";
import { activeLimit } from "@/modules/ai/hooks/proposalState";
import {
  acceptAiPhotoAction,
  confirmAiPhotoAction,
} from "@/modules/drafts/actions";
import { variantName } from "@/modules/drafts/colors";
import {
  aiPhotoId,
  PHOTO_PRICE_USD,
  PhotoFormatSchema,
} from "@/modules/drafts/photoProposal";
import type { DraftColor } from "@/modules/drafts/schemas";
import type { AiState } from "@/modules/drafts/types";
import type { AiVersionView } from "@/server/ai/types";
import { Picture, pictureOf } from "../photos/PhotoTile";
import type { StageProps } from "../types";
import { type Choice, changedHere, isInColor, KIND_LABELS } from "./aiPhotos";
import type { KindProposal } from "./PhotoAi";
import SceneField from "./SceneField";
import type { AiPhotosStage, AiWindowTarget } from "./useAiPhotos";

const MAX_PHOTOS = 4;

type Props = StageProps<"photos"> & {
  ai: AiState;
  color: DraftColor;
  colorName: string;
  shared: AiPhotosStage;
  item: KindProposal;
  target: AiWindowTarget;
  onChoice: (next: Choice) => void;
};

/** The photos of the shoe on the left, the proposal next to them, the fields and the AI bar below (spec §4). */
export default function AiWindow({
  ai,
  draft,
  color,
  colorName,
  photos,
  flush,
  shared,
  item,
  target,
  onChoice,
}: Props) {
  const { kind, subjectKey, proposal, isReading, data, usable, base } = item;
  const { request, missing, sameShot } = data;
  const run = useRunAction();
  const { showToast } = useToast();
  const ids = useId();
  const [isAccepting, setIsAccepting] = useState(false);
  // A second click comes before the render that shows the first one.
  const accepting = useRef(false);
  const acceptedId = useRef<string>(undefined);

  const { state, selected, versions } = proposal;
  const isBusy = state === "GENERATING" || state === "FIXING";

  // Opened from an accepted photo: show its version.
  const shownFor = useRef<string>(undefined);
  useEffect(() => {
    if (!target.photoId || shownFor.current === target.photoId) return;
    const version = versions.find(
      (other) => aiPhotoId(subjectKey, other) === target.photoId,
    );
    if (!version) return;
    shownFor.current = target.photoId;
    proposal.select(version.n);
  }, [target.photoId, versions, subjectKey, proposal]);

  async function accept({ n }: AiVersionView) {
    if (accepting.current) return;
    accepting.current = true;
    setIsAccepting(true);
    const input = { draftId: draft.id, colorId: color.id, kind, n };
    const finish = () => {
      accepting.current = false;
      setIsAccepting(false);
    };
    if (!(await flush())) {
      showToast(
        "Ostatnia zmiana nie jest zapisana, więc nie można przyjąć zdjęcia. Zapisz ją i spróbuj ponownie.",
        "error",
      );
      return finish();
    }
    changedHere.add(subjectKey);
    const accepted = await run(acceptAiPhotoAction(input));
    if (!accepted) return finish();
    acceptedId.current = accepted.data.id;
    const { saved, isUndone } = shared.place(color.id, kind, accepted.data);
    shared.close();
    // Without the save there is no photo in the color to confirm, and after "Cofnij" nothing to confirm either.
    if ((await saved) && !isUndone()) {
      await run(confirmAiPhotoAction(input));
      proposal.refresh();
    }
    finish();
  }

  const baseColor = base && draft.colors.find(({ id }) => id === base.colorId);
  const chosen = request.photoIds.flatMap((id) =>
    photos[id] ? [photos[id]] : [],
  );
  // Without versions, e.g. after 30 days, the accepted photo is still shown.
  const proposalUrl = selected
    ? selected.imageUrl
    : target.photoId
      ? photos[target.photoId]?.url
      : null;
  const title = `${KIND_LABELS[kind]} AI: ${colorName}`;
  /** The color that holds the version, also after it was moved. */
  const colorOfVersion = (version: AiVersionView) =>
    draft.colors.find(({ photoIds }) =>
      isInColor(subjectKey, version, photoIds),
    );
  // The accepted version is in no color after "Cofnij" or a removal: it can be accepted again (spec §3).
  const shownState =
    state === "ACCEPTED" && selected && !colorOfVersion(selected)
      ? "PROPOSAL"
      : state;

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && shared.close()}>
      <DialogContent
        className="max-h-[92svh]! overflow-y-auto scrollbar scrollbar-track-transparent scrollbar-thumb-secondary md:max-w-6xl"
        // Events of a portal bubble to the color card, which takes dropped files.
        onDragOver={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const photoId = acceptedId.current ?? target.photoId;
          const place = `${color.id} ${kind}`;
          (
            (photoId &&
              document.querySelector<HTMLElement>(
                `[data-photo="${photoId}"] [data-stays]`,
              )) ||
            document.querySelector<HTMLElement>(`[data-ai-tile="${place}"]`) ||
            document.querySelector<HTMLElement>(`[data-ai-add="${place}"]`)
          )?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            Zdjęcia buta, propozycja AI i dane do jej wygenerowania.
          </DialogDescription>
        </DialogHeader>

        <div className="grid shrink-0 gap-4 md:h-[min(40svh,24rem)] md:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1fr)]">
          <fieldset
            disabled={isBusy}
            aria-describedby={`${ids}-hint`}
            className="flex min-h-0 min-w-0 flex-col gap-1 overflow-y-auto scrollbar scrollbar-track-transparent scrollbar-thumb-secondary"
          >
            <legend className="text-sm font-medium">Zdjęcia buta</legend>
            <p id={`${ids}-hint`} className="text-xs text-muted-foreground">
              Najlepiej oba boki i podeszwa.
            </p>
            {color.photoIds.map((id, index) => {
              const photo = photos[id];
              if (!photo || !usable.includes(id)) return null;
              const isChecked = request.photoIds.includes(id);
              return (
                <Label
                  key={id}
                  className="flex items-center gap-2 rounded-xs border p-1 font-normal"
                >
                  <Checkbox
                    checked={isChecked}
                    disabled={
                      !isChecked && request.photoIds.length >= MAX_PHOTOS
                    }
                    onCheckedChange={(checked) =>
                      onChoice({
                        photoIds:
                          checked === true
                            ? [...request.photoIds, id]
                            : request.photoIds.filter((other) => other !== id),
                      })
                    }
                  />
                  <span className="size-14 shrink-0 overflow-hidden rounded-xs">
                    <Picture url={pictureOf(photo)} alt="" />
                  </span>
                  Zdjęcie {index + 1}
                </Label>
              );
            })}
          </fieldset>
          <figure className="flex min-h-0 flex-col gap-1">
            <figcaption className="text-sm text-muted-foreground">
              Oryginał
            </figcaption>
            <div
              className={`grid min-h-0 flex-1 auto-rows-fr gap-1 ${chosen.length > 1 ? "grid-cols-2" : ""}`}
            >
              {chosen.length === 0 ? (
                <p className="flex items-center justify-center rounded-xs border border-dashed p-4 text-center text-sm text-muted-foreground">
                  Zaznacz zdjęcia buta.
                </p>
              ) : (
                chosen.map((photo) => (
                  <div
                    key={photo.id}
                    className="min-h-32 overflow-hidden rounded-xs border"
                  >
                    <Picture
                      url={photo.url ?? pictureOf(photo)}
                      alt={`Zdjęcie ${color.photoIds.indexOf(photo.id) + 1}`}
                    />
                  </div>
                ))
              )}
            </div>
          </figure>
          <figure className="flex min-h-0 flex-col gap-1">
            <figcaption className="text-sm text-muted-foreground">
              Propozycja
            </figcaption>
            <div
              className={`min-h-64 flex-1 overflow-hidden rounded-xs border md:min-h-0 ${proposalUrl ? "" : "border-dashed"} ${isBusy ? "opacity-50" : ""}`}
            >
              {proposalUrl ? (
                <Picture url={proposalUrl} alt={`Propozycja: ${title}`} />
              ) : null}
            </div>
          </figure>
        </div>
        {proposalUrl && (
          <p className="shrink-0 text-sm text-muted-foreground">
            Sprawdź, czy kolor, podeszwa i szczegóły buta są takie same jak na
            oryginale.
          </p>
        )}

        {/* Only the fields scroll: the pictures and the bar stay in view. */}
        <div className="min-h-28 flex-auto overflow-y-auto scrollbar scrollbar-track-transparent scrollbar-thumb-secondary px-1">
          <fieldset
            disabled={isBusy}
            className="grid min-w-0 gap-4 md:grid-cols-2"
          >
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`${ids}-shoe`}>Opis buta</Label>
                <Input
                  id={`${ids}-shoe`}
                  value={request.shoe}
                  maxLength={200}
                  placeholder="np. śniegowce damskie EU 36–41"
                  onChange={(event) => shared.setShoe(event.target.value)}
                />
              </div>
              {baseColor && (
                <Label className="flex items-center gap-2 font-normal">
                  <Checkbox
                    checked={sameShot}
                    onCheckedChange={(checked) =>
                      onChoice({ sameShot: checked === true })
                    }
                  />
                  To samo ujęcie co w kolorze {variantName(baseColor)}
                </Label>
              )}
              {kind === "use" && !sameShot && (
                <div className="flex flex-col gap-2">
                  <span id={`${ids}-format`} className="text-sm font-medium">
                    Format
                  </span>
                  <RadioGroup
                    aria-labelledby={`${ids}-format`}
                    className="gap-2"
                    value={request.format}
                    onValueChange={(value) =>
                      onChoice({ format: PhotoFormatSchema.parse(value) })
                    }
                  >
                    <Label className="flex items-center gap-2 font-normal">
                      <RadioGroupItem value="square" />
                      Kwadrat: od pasa w dół, bez twarzy
                    </Label>
                    <Label className="flex items-center gap-2 font-normal">
                      <RadioGroupItem value="portrait" />
                      Pion 2:3: cała sylwetka z twarzą
                    </Label>
                  </RadioGroup>
                  {request.format === "portrait" && (
                    <p className="text-xs text-muted-foreground">
                      Allegro ukrywa zdjęcia z twarzą w Katalogu.
                    </p>
                  )}
                </div>
              )}
            </div>
            {kind === "use" && !sameShot && (
              <SceneField
                ai={ai}
                draftId={draft.id}
                colorId={color.id}
                flush={flush}
                photoIds={request.photoIds}
                shoe={request.shoe}
                scene={request.scene}
                onScene={(scene) => onChoice({ scene })}
              />
            )}
          </fieldset>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="min-w-0 max-w-full">
            <AiProposalBar
              key={subjectKey}
              proposal={{
                ...proposal,
                state: shownState,
                pending: proposal.pending || isReading,
              }}
              label="Generuj"
              costUsd={PHOTO_PRICE_USD}
              generateOff={missing !== null}
            >
              {(version) => {
                const holder = colorOfVersion(version);
                if (holder && holder.id !== color.id)
                  return (
                    <p className="text-sm text-muted-foreground">
                      Zdjęcie jest w kolorze{" "}
                      {variantName(holder) || "bez nazwy"}.
                    </p>
                  );
                return holder ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {/* The bar says who accepted it, once the acceptance is confirmed. */}
                    {shownState !== "ACCEPTED" && (
                      <p className="flex items-center gap-1.5 text-sm">
                        <Check aria-hidden className="size-4 text-success" />
                        Zaakceptowane
                      </p>
                    )}
                    {/* Moving to another color and the thumbnail live in the usual window, also for the keyboard. */}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        shared.openDialog(aiPhotoId(subjectKey, version))
                      }
                    >
                      Otwórz zdjęcie
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    className="aria-disabled:opacity-50"
                    // Not `disabled` while it saves: the button would lose the focus.
                    aria-disabled={isAccepting || undefined}
                    onClick={() => void accept(version)}
                  >
                    <Check aria-hidden />
                    {kind === "thumb"
                      ? "Akceptuj i ustaw jako pierwsze"
                      : "Akceptuj"}
                  </Button>
                );
              }}
            </AiProposalBar>
          </div>
          {missing && !isBusy && !activeLimit(proposal.limits, "image") && (
            <p className="text-sm text-muted-foreground">{missing}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
