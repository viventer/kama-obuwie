"use client";

import { TriangleAlert } from "lucide-react";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/useToast";
import { findOtherColorName, variantName } from "@/modules/drafts/colors";
import type { DraftColor } from "@/modules/drafts/schemas";
import { isFieldDisabled, sizesOf, titleLimit } from "@/modules/drafts/stages";
import DraftPicture from "../description/DraftPicture";
import type { StageProps } from "../types";
import TitleAi from "./TitleAi";

/** The offer titles of all colors, one under another. */
export default function OfferTitles(props: StageProps<"titles">) {
  const { draft, context, save } = props;
  const { showToast } = useToast();
  const limit = titleLimit(sizesOf(context.sizingTable));
  const [first, ...rest] = draft.colors;
  const targets = rest.filter(
    ({ id }) => !isFieldDisabled(props, `title:${id}`),
  );

  /** Sets the titles given by color id, and leaves the other colors as they are. */
  const setTitles = (titles: Map<string, string>) =>
    void save((current) => ({
      ...current,
      colors: current.colors.map((color) => ({
        ...color,
        title: titles.get(color.id) ?? color.title,
      })),
    }));

  const copyFirst = () => {
    const before = new Map(targets.map(({ id, title }) => [id, title]));
    setTitles(new Map(targets.map(({ id }) => [id, first.title])));
    showToast(
      "Tytuł skopiowany do pozostałych kolorów.",
      "default",
      undefined,
      {
        label: "Cofnij",
        onClick: () =>
          void save((current) => ({
            ...current,
            colors: current.colors.map((color) =>
              // A title changed after the copy stays.
              color.title === first.title && before.has(color.id)
                ? { ...color, title: before.get(color.id) ?? "" }
                : color,
            ),
          })),
      },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Tytuły ofert</h2>
        </CardTitle>
        <CardDescription>Rozmiar dopisze się sam.</CardDescription>
        {rest.length > 0 && (
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!first.title.trim() || targets.length === 0}
              onClick={copyFirst}
            >
              Kopiuj pierwszy tytuł do pozostałych ({rest.length})
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {draft.colors.map((color) => (
          <TitleRow
            key={color.id}
            {...props}
            color={color}
            limit={limit}
            onChange={(title) => setTitles(new Map([[color.id, title]]))}
          />
        ))}
      </CardContent>
    </Card>
  );
}

function TitleRow({
  color,
  limit,
  onChange,
  ...props
}: StageProps<"titles"> & {
  color: DraftColor;
  limit: number;
  onChange(title: string): void;
}) {
  const { draft, photos } = props;
  const id = useId();
  const field = `title:${color.id}` as const;
  const name = variantName(color);
  const length = color.title.trim().length;
  const otherColor =
    color.color &&
    findOtherColorName(
      color.title,
      color,
      draft.colors.filter(({ id: other }) => other !== color.id),
    );

  return (
    <div className="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-4">
      <DraftPicture photo={photos[color.photoIds[0]]} alt={name} />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor={id}>{name}</Label>
          {draft.colorsToCheck.titles?.includes(color.id) && (
            <Badge>Nowy</Badge>
          )}
        </div>
        <div data-field={field}>
          <Input
            id={id}
            value={color.title}
            autoComplete="off"
            className="h-12 max-w-none text-lg md:text-lg"
            disabled={isFieldDisabled(props, field)}
            aria-invalid={length > limit}
            aria-describedby={`${id}-hint`}
            onChange={(event) => onChange(event.target.value)}
          />
          <div id={`${id}-hint`} className="mt-1 flex gap-4 text-sm">
            {otherColor && (
              <span className="flex items-start gap-1">
                <TriangleAlert
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 text-destructive"
                />
                Popraw kolor: w tytule jest nazwa koloru „{otherColor}”, a to
                kolor {name}.
              </span>
            )}
            <span
              className={
                length > limit
                  ? "ml-auto text-destructive"
                  : "ml-auto text-muted-foreground"
              }
            >
              {length}/{limit}
            </span>
          </div>
        </div>
        <TitleAi {...props} color={color} />
      </div>
    </div>
  );
}
