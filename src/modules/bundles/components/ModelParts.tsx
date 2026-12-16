import { ImageOff } from "lucide-react";
import { getImageUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";
import type { BundleModel } from "../schemas";
import { coloursLabel, offersLabel, pairsLabel } from "./format";
import { offersOf, pairsBySize } from "./model";

export function Thumb({
  url,
  small = false,
}: {
  url: string | null;
  small?: boolean;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-xs bg-foreground/8 text-muted-foreground",
        small ? "size-9" : "size-12",
      )}
    >
      {url ? (
        // biome-ignore lint/performance/noImgElement: a small thumbnail from our own storage, many on one page
        <img
          src={getImageUrl(url)}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full bg-white object-cover"
        />
      ) : (
        <ImageOff aria-hidden className={small ? "size-4" : "size-5"} />
      )}
    </span>
  );
}

/** "3 kolory, 18 ofert". */
export const modelMeta = (model: BundleModel): string =>
  `${coloursLabel(model.colours.length)}, ${offersLabel(offersOf(model).length)}`;

/** The pairs of a model in the given sizes. A size without pairs is shown as not available. */
export function Sizes({
  model,
  sizes,
}: {
  model: BundleModel;
  sizes: string[];
}) {
  const pairs = pairsBySize(model);
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1 p-0 text-[0.8125rem] tabular-nums">
      {sizes.map((size) => {
        const count = pairs.get(size);
        return count ? (
          <li key={size} className="rounded-xs bg-foreground/8 px-1.5 py-px">
            <span className="font-bold">{size}</span> {pairsLabel(count)}
          </li>
        ) : (
          <li
            key={size}
            className="px-1.5 py-px text-muted-foreground line-through"
          >
            {size}
            <span className="sr-only">: niedostępny</span>
          </li>
        );
      })}
    </ul>
  );
}
