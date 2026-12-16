import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { variantName } from "@/modules/drafts/colors";
import { sectionImages, sectionName } from "@/modules/drafts/description";
import type { DraftColor, DraftSection } from "@/modules/drafts/schemas";
import type { DraftPhotoView } from "@/modules/drafts/types";
import DraftPicture from "./DraftPicture";
import { lacksNumber, photoOfNumber } from "./SectionImage";

/** The person chooses a number, so only numbers every color has can be chosen. */
export default function PhotoNumberDialog({
  chosen,
  colors,
  photos,
  sections,
  onChoose,
  onClose,
}: {
  chosen: string;
  colors: DraftColor[];
  photos: Record<string, DraftPhotoView>;
  sections: DraftSection[];
  onChoose(number: string): void;
  onClose(): void;
}) {
  const count = Math.max(0, ...colors.map(({ photoIds }) => photoIds.length));
  const numbers = Array.from({ length: count }, (_, index) => `${index + 1}`);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Wybierz zdjęcie do opisu</DialogTitle>
          <DialogDescription>
            Wybierasz numer. Każdy kolor wstawi swoje zdjęcie o tym numerze,
            dlatego numer musi mieć każdy kolor. Brakujące zdjęcia dodasz w
            etapie Zdjęcia.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
          {numbers.map((number) => {
            const lacking = colors.filter((color) =>
              lacksNumber(color, number),
            );
            const user = sections.find((section) =>
              sectionImages(section).includes(number),
            );
            return (
              <button
                key={number}
                type="button"
                disabled={lacking.length > 0}
                aria-pressed={chosen === number}
                onClick={() => onChoose(number)}
                className="flex cursor-pointer flex-col gap-1 rounded-xs border-2 p-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-ring disabled:cursor-default disabled:opacity-60"
              >
                <b>Nr {number}</b>
                {colors.map((color) =>
                  lacksNumber(color, number) ? (
                    <span
                      key={color.id}
                      className="flex aspect-[8/7] items-center justify-center rounded-xs bg-muted"
                    >
                      <X aria-hidden className="size-4" />
                    </span>
                  ) : (
                    <DraftPicture
                      key={color.id}
                      photo={photoOfNumber(photos, color, number)}
                      alt={variantName(color)}
                    />
                  ),
                )}
                <span className="text-xs text-muted-foreground">
                  {lacking.length > 0
                    ? `brak: ${lacking.map(variantName).join(", ")}`
                    : user &&
                      `użyte: ${sectionName(user, sections).toLowerCase()}`}
                </span>
              </button>
            );
          })}
        </div>
        {count === 0 && (
          <p className="text-sm">
            Nie ma jeszcze zdjęć. Dodaj je w etapie Zdjęcia.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
