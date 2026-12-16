"use client";

import { Check, ChevronDown, ChevronUp, Lock, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/useToast";
import { sectionName, sectionText } from "@/modules/drafts/description";
import type { DraftSection } from "@/modules/drafts/schemas";
import { isFieldDisabled } from "@/modules/drafts/stages";
import type { StageProps } from "../types";
import LayoutPicker from "./LayoutPicker";
import SectionAi from "./SectionAi";
import SectionImage from "./SectionImage";
import SizeGuide from "./SizeGuide";
import {
  changeLayout,
  elementsOf,
  type SectionLayout,
  setElement,
  updateSection,
} from "./sections";
import TextBlock from "./TextBlock";

export default function SectionCard({
  section,
  index,
  parameterNames,
  onMove,
  onRemove,
  onPickImage,
  ...props
}: StageProps<"description"> & {
  section: DraftSection;
  index: number;
  parameterNames: string[];
  onMove(by: -1 | 1): void;
  onRemove(): void;
  onPickImage(element: number): void;
}) {
  const { draft, photos, context, save } = props;
  const { showToast } = useToast();
  const name = sectionName(section, draft.description);
  // "description" opens every section, a problem of one section only that one.
  const isListClosed = isFieldDisabled(props, "description");
  const isClosed =
    isListClosed && isFieldDisabled(props, `section:${section.id}`);
  const layout = section.row.elementsTypes.join(".");
  // What an earlier layout had no place for, until the stage is left.
  const spare = useRef<ReturnType<typeof changeLayout>["spare"]>([]);

  const update = (change: (section: DraftSection) => DraftSection) =>
    void save((current) => ({
      description: updateSection(current.description, section.id, change),
    }));

  const setLayout = (next: SectionLayout) => {
    const before = { section, spare: spare.current };
    const changed = changeLayout(section.row, next, spare.current);
    spare.current = changed.spare;
    update((current) => ({ ...current, row: changed.row }));
    if (changed.spare.some(({ type }) => type === "text"))
      showToast(
        "Ten układ nie ma miejsca na cały tekst.",
        "default",
        undefined,
        {
          label: "Cofnij",
          onClick: () => {
            spare.current = before.spare;
            update(() => before.section);
          },
        },
      );
  };

  const state =
    sectionText(section) === "written"
      ? "written"
      : sectionText(section) === "start"
        ? "start"
        : null;

  return (
    <Card className="gap-3 py-4">
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-medium">{name}</h2>
            {state === "written" && (
              <span className="flex items-center gap-1 text-sm">
                <Check aria-hidden className="size-4" />
                Tekst gotowy
              </span>
            )}
            {state === "start" && (
              <span className="text-sm text-muted-foreground">
                Wpisane: rozmiar, długość wkładki i kolor
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {section.kind === "text" && (
              <LayoutPicker
                value={layout}
                onChange={setLayout}
                disabled={isClosed}
              />
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Przesuń wyżej: ${name}`}
              title={`Przesuń wyżej: ${name}`}
              disabled={isListClosed || index === 0}
              onClick={() => onMove(-1)}
            >
              <ChevronUp />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Przesuń niżej: ${name}`}
              title={`Przesuń niżej: ${name}`}
              disabled={isListClosed || index === draft.description.length - 1}
              onClick={() => onMove(1)}
            >
              <ChevronDown />
            </Button>
            {section.kind === "size" ? (
              <span
                className="flex size-9 items-center justify-center"
                title="Rozmiarówki nie można usunąć"
              >
                <Lock
                  className="size-4"
                  role="img"
                  aria-label="Rozmiarówki nie można usunąć"
                />
              </span>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Usuń sekcję: ${name}`}
                title={`Usuń sekcję: ${name}`}
                disabled={isListClosed}
                onClick={onRemove}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </div>

        <div data-field={`section:${section.id}`}>
          {section.kind === "title" && (
            <div className="rounded-xs border p-3">
              <p className="text-lg font-medium">
                {draft.colors[0]?.title || "Tytuł oferty"}
              </p>
              <p className="text-sm text-muted-foreground">
                Wstawia się sam, dla każdego koloru jego własny.
              </p>
            </div>
          )}
          {section.kind === "size" && (
            <SizeGuide sizingTable={context.sizingTable} />
          )}
          {section.kind === "text" && (
            <div
              className={
                section.row.elements.length > 1
                  ? "grid items-start gap-3 md:grid-cols-2"
                  : "grid items-start gap-3 md:max-w-1/2"
              }
            >
              {elementsOf(section.row).map(({ type, element }, at) => {
                const key = `${type}-${at}`;
                return type === "image" ? (
                  <SectionImage
                    key={key}
                    number={element.image ?? ""}
                    colors={draft.colors}
                    photos={photos}
                    sectionLabel={name}
                    onPick={() => onPickImage(at)}
                    disabled={isClosed}
                  />
                ) : (
                  <TextBlock
                    key={key}
                    section={section}
                    content={element.content ?? ""}
                    colors={draft.colors}
                    parameterNames={parameterNames}
                    onChange={(content) =>
                      update((current) => setElement(current, at, { content }))
                    }
                    onChecked={() =>
                      update(
                        ({ foreignSpecificationOf: _, ...current }) => current,
                      )
                    }
                    disabled={isClosed}
                  />
                );
              })}
            </div>
          )}
        </div>
        {section.kind === "text" && <SectionAi {...props} section={section} />}
      </CardContent>
    </Card>
  );
}
