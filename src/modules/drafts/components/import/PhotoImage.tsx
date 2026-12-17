"use client";

import { ImageOff } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { thumbnailOf } from "@/modules/drafts/client/thumbnail";

/**
 * The address of a picture made from a file of this window, released when it is not shown any more. A thumbnail unless
 * `isFull`: hundreds of photos of a session would not fit in memory in full size.
 */
function useFileUrl(file: File | undefined, isFull: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    let address: string | null = null;
    let isGone = false;
    void (
      isFull
        ? Promise.resolve<Blob>(file)
        : thumbnailOf(file).then(({ blob }) => blob)
    )
      .then((blob) => {
        if (isGone) return;
        address = URL.createObjectURL(blob);
        setUrl(address);
      })
      // A file that is not a picture: the tile says so from its upload.
      .catch(() => {});
    return () => {
      isGone = true;
      if (address) URL.revokeObjectURL(address);
      setUrl(null);
    };
  }, [file, isFull]);
  return url;
}

/** The file of this window before the one in Storage, so the picture does not load again after the upload. */
export default function PhotoImage({
  url,
  file,
  isFull = false,
  className,
}: {
  url: string | null | undefined;
  file: File | undefined;
  isFull?: boolean;
  className?: string;
}) {
  const local = useFileUrl(file, isFull);
  const source = file ? local : url;
  if (!source)
    return (
      <span
        className={cn(
          "flex size-full items-center justify-center bg-muted",
          className,
        )}
      >
        <ImageOff aria-hidden className="size-5 text-muted-foreground" />
      </span>
    );
  return (
    // biome-ignore lint/performance/noImgElement: a blob address or a signed address of our storage
    <img
      src={source}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn("size-full object-contain", className)}
    />
  );
}
