import { CircleAlert, ImageIcon, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { variantName } from "@/modules/drafts/colors";
import type { DraftColor } from "@/modules/drafts/schemas";
import type { DraftPhotoView } from "@/modules/drafts/types";
import DraftPicture from "./DraftPicture";

/** The photo of a color with this number, counted from 1. */
export const photoOfNumber = (
  photos: Record<string, DraftPhotoView>,
  color: DraftColor,
  number: string,
): DraftPhotoView | undefined => photos[color.photoIds[Number(number) - 1]];

export const lacksNumber = (color: DraftColor, number: string): boolean =>
  !color.photoIds[Number(number) - 1];

/** An image of a section: its number, and the photo each color puts there. */
export default function SectionImage({
  number,
  colors,
  photos,
  sectionLabel,
  onPick,
  disabled,
}: {
  /** "" until one is chosen. */
  number: string;
  colors: DraftColor[];
  photos: Record<string, DraftPhotoView>;
  /** The name of the section, for the name of the button. */
  sectionLabel: string;
  onPick(): void;
  disabled: boolean;
}) {
  const lacking = number
    ? colors.filter((color) => lacksNumber(color, number))
    : [];
  const first = colors.find((color) => !lacksNumber(color, number));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <button
        type="button"
        aria-label={
          number
            ? `Zmień zdjęcie nr ${number}, ${sectionLabel}`
            : `Wybierz zdjęcie, ${sectionLabel}`
        }
        disabled={disabled}
        onClick={onPick}
        className="relative block w-full cursor-pointer rounded-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
      >
        {number ? (
          <>
            <DraftPicture
              photo={first && photoOfNumber(photos, first, number)}
              alt=""
            />
            <Badge className="absolute top-2 right-2">Nr {number}</Badge>
          </>
        ) : (
          <span className="flex aspect-[8/7] flex-col items-center justify-center gap-2 rounded-xs border-2 border-dashed">
            <ImageIcon aria-hidden className="size-8" />
            Wybierz zdjęcie
          </span>
        )}
      </button>
      {number && colors.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {colors.map((color) => (
            <li
              key={color.id}
              title={`${variantName(color)}${lacksNumber(color, number) ? ": brak zdjęcia" : ""}`}
            >
              {lacksNumber(color, number) ? (
                <span className="flex aspect-[8/7] w-14 items-center justify-center rounded-xs border border-destructive">
                  <X
                    aria-label={`${variantName(color)}: brak zdjęcia`}
                    className="size-4 text-destructive"
                  />
                </span>
              ) : (
                <DraftPicture
                  photo={photoOfNumber(photos, color, number)}
                  alt={variantName(color)}
                  className="w-14"
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {lacking.length > 0 && (
        <p className="flex items-start gap-1 text-sm">
          <CircleAlert
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-destructive"
          />
          Brak zdjęcia nr {number}: {lacking.map(variantName).join(", ")}.
          Wybierz inny numer albo dodaj zdjęcie.
        </p>
      )}
    </div>
  );
}
