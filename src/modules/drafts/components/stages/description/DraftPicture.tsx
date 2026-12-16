import Image from "next/image";
import { cn } from "@/lib/utils";
import type { DraftPhotoView } from "@/modules/drafts/types";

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
  return (
    <span
      className={cn(
        "relative block aspect-[8/7] overflow-hidden rounded-xs bg-muted",
        className,
      )}
    >
      {photo?.url && (
        // Signed addresses of Storage change and are not worth optimizing.
        <Image
          src={photo.url}
          alt={alt}
          fill
          unoptimized
          className="object-contain"
        />
      )}
    </span>
  );
}
