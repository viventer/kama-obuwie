"use client";

import Image from "next/image";
import {
  createElement,
  Fragment,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { choosingSizeImageFilePath } from "@/lib/constants";
import { getImageUrl } from "@/lib/image-url";
import { draftPrices } from "@/modules/drafts/stages";
import type { OptionList } from "@/modules/drafts/types";
import { convertToAllegroDescription } from "@/modules/offers/allegroOffers";
import { getFormattedSizingTable } from "@/modules/offers/sizingTableHtml";
import { pictureOf } from "../photos/PhotoTile";
import type { StageProps } from "../types";
import { colorName } from "./offerPlan";
import TermSelect from "./TermSelect";

type Sections = Awaited<
  ReturnType<typeof convertToAllegroDescription>
>["sections"];

/** "Podgląd oferty": one color and one size, with the description filled by the same function as the real offer. */
export default function OfferPreview({
  draft,
  photos,
  context: { sizingTable },
  lists: { saleTerms },
  onClose,
}: Pick<StageProps<"publish">, "draft" | "photos" | "context" | "lists"> & {
  onClose: () => void;
}) {
  const lengths = sizingTable?.insoleLengths ?? [];
  const [colorId, setColorId] = useState(draft.colors[0]?.id);
  const [size, setSize] = useState(lengths[0]?.size);
  const color = draft.colors.find(({ id }) => id === colorId);
  const length = lengths.find((item) => item.size === size)?.insoleLength;
  const title = color?.title.trim() ?? "";

  const pictureUrl = (id: string) => photos[id] && pictureOf(photos[id]);

  const [sections, setSections] = useState<Sections>([]);
  useEffect(() => {
    let isShown = true;
    const urls = (color?.photoIds ?? []).map((id) => pictureUrl(id) ?? "");
    convertToAllegroDescription(
      draft.description.map(({ row }) => row),
      [...urls, getImageUrl(choosingSizeImageFilePath)],
      {
        rozmiar: size ?? "",
        kolor: color?.color ?? "",
        marka: draft.brand,
        "kod producenta": draft.manufacturerCode,
        rozmiarówka: getFormattedSizingTable(lengths),
        "długość wkładki":
          length === undefined ? "" : `${String(length).replace(".", ",")} cm`,
        "tytuł oferty": title,
      },
    ).then((result) => {
      if (isShown) setSections(result.sections);
    });
    return () => {
      isShown = false;
    };
  }, [draft, photos, sizingTable, colorId, size]);

  const price = draftPrices(draft).AL1;
  const { shippingRateId, returnPolicyId } = draft.offerSettings;
  const nameIn = (list: OptionList | undefined, id: string | undefined) =>
    list?.find((item) => item.id === id)?.name;
  const terms = [
    nameIn(saleTerms?.shippingRates, shippingRateId),
    nameIn(saleTerms?.returnPolicies, returnPolicyId),
  ].filter(Boolean);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] sm:max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Podgląd oferty</DialogTitle>
          <DialogDescription>
            Tak zobaczy ją klient na Allegro, dla jednego koloru i rozmiaru.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <TermSelect
            field="preview-color"
            label="Kolor"
            options={draft.colors.map((item) => ({
              id: item.id,
              name: colorName(item),
            }))}
            value={colorId}
            disabled={false}
            onChange={(id) => id && setColorId(id)}
          />
          {lengths.length > 0 && (
            <TermSelect
              field="preview-size"
              label="Rozmiar"
              options={lengths.map((item) => ({
                id: item.size,
                name: item.size,
              }))}
              value={size}
              disabled={false}
              onChange={(next) => next && setSize(next)}
            />
          )}
        </div>
        <div className="flex flex-wrap items-start gap-4">
          <Picture
            url={pictureUrl(color?.photoIds[0] ?? "") ?? undefined}
            className="w-48"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <b className="text-lg">
              {title ? `${title} ${size ?? ""}` : "Brak tytułu"}
            </b>
            <span className="text-xl">
              {price ? `${price.replace(".", ",")} zł` : "Brak ceny"}
            </span>
            <span className="text-sm text-muted-foreground">
              {terms.join(", ")}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-6 border-t pt-4">
          {sections.map(({ items }, index) => (
            <div
              key={index}
              className={`grid gap-4 ${items.length > 1 ? "md:grid-cols-2" : ""}`}
            >
              {items.map((item, place) =>
                item.type === "IMAGE" ? (
                  <Picture key={place} url={item.url} />
                ) : (
                  <div
                    key={place}
                    className="flex min-w-0 flex-col gap-2 [&_h1]:text-xl [&_h1]:font-medium [&_h2]:text-lg [&_h2]:font-medium [&_li]:ml-5 [&_ul]:list-disc [&_ol]:list-decimal"
                  >
                    {htmlToReact(item.content ?? "")}
                  </div>
                ),
              )}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Picture({
  url,
  className = "",
}: {
  url: string | undefined;
  className?: string;
}) {
  return (
    <span
      className={`relative flex aspect-[8/7] items-center justify-center overflow-hidden rounded-xs bg-muted text-sm text-muted-foreground ${className}`}
    >
      {url ? (
        // Signed addresses of Storage change and are not worth optimizing.
        <Image src={url} alt="" fill unoptimized className="object-contain" />
      ) : (
        "Brak zdjęcia"
      )}
    </span>
  );
}

/** The tags Allegro allows. Anything else, e.g. from an imported description, shows only its text. */
const TAGS = new Set(["h1", "h2", "p", "ul", "ol", "li", "b"]);

const htmlToReact = (html: string): ReactNode[] =>
  [...new DOMParser().parseFromString(html, "text/html").body.childNodes].map(
    nodeToReact,
  );

function nodeToReact(node: ChildNode, key: number): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  const tag = node.nodeName.toLowerCase();
  return createElement(
    TAGS.has(tag) ? tag : Fragment,
    { key },
    ...[...node.childNodes].map(nodeToReact),
  );
}
