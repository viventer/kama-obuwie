"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCutouts } from "@/modules/drafts/components/cutout/CutoutProvider";
import type { DraftPhotoView } from "@/modules/drafts/types";

/**
 * The state of the cutout over a tile, or in the place of the result in the window of a photo. When the card cannot be
 * changed, the tile has no button and the one in the window is disabled.
 */
export default function PhotoProcessing({
  photo,
  name,
  place,
  disabled,
}: {
  photo: DraftPhotoView;
  /** For the label of "Ponów", e.g. "zdjęcie 2, czarny". */
  name: string;
  place: "tile" | "dialog";
  disabled: boolean;
}) {
  const { stateOf, busy, retry } = useCutouts();
  const state = stateOf(photo);
  if (state.kind !== "processing" && state.kind !== "failed") return null;
  const isTile = place === "tile";

  return (
    <div
      className={`absolute inset-0 flex flex-col items-center justify-center text-center ${
        isTile
          ? "pointer-events-none gap-1 bg-background/70 px-8 py-1 text-xs"
          : "gap-2 p-4 text-sm"
      }`}
    >
      {state.kind === "processing" ? (
        <>
          <LoaderCircle
            aria-hidden
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          <span>Usuwam tło</span>
        </>
      ) : (
        <>
          <CircleAlert aria-hidden className="size-4 text-destructive" />
          <span>Nie udało się wyciąć</span>
          {!isTile && (
            <span className="text-muted-foreground">{state.reason}</span>
          )}
          {!(isTile && disabled) && (
            <Button
              size="sm"
              className={`pointer-events-auto aria-disabled:opacity-50 ${isTile ? "h-6 px-2 text-xs" : ""}`}
              aria-label={`Ponów usuwanie tła: ${name}`}
              aria-disabled={busy.has(photo.id)}
              disabled={disabled}
              // The tile under it starts a drag.
              onPointerDown={(event) => event.stopPropagation()}
              onClick={({ currentTarget: button }) =>
                retry(photo.id, () => {
                  // The button goes away: the focus moves to what stays.
                  if (document.activeElement !== button) return;
                  button
                    .closest(isTile ? "li" : '[role="dialog"]')
                    ?.querySelector<HTMLElement>("[data-stays]")
                    ?.focus();
                })
              }
            >
              Ponów
            </Button>
          )}
        </>
      )}
    </div>
  );
}
