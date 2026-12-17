import Image from "next/image";
import { cn } from "@/lib/utils";
import type { DraftPhotoView } from "@/modules/drafts/types";
import { pictureOf } from "../photos/PhotoTile";

/** A photo of a draft in a box of the size the parent gives. A grey box while there is none to show. */
export default function DraftPicture({
  photo,
  alt,
  className,
}: {
  photo: DraftPhotoView | undefined;
  alt: string;
  className?: string;
}) {
  const url = photo && pictureOf(photo);
  return (
    <span
      className={cn(
        "relative block aspect-[8/7] overflow-hidden rounded-xs bg-muted",
        className,
      )}
    >
      {url && (
        // Signed addresses of Storage change and are not worth optimizing.
        <Image
          src={url}
          alt={alt}
          fill
          unoptimized
          className="object-contain"
        />
      )}
    </span>
  );
}
