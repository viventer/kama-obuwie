"use client";

import {
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/admin/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { sectionName, sectionText } from "@/modules/drafts/description";
import type { DraftSection } from "@/modules/drafts/schemas";
import { isFieldDisabled } from "@/modules/drafts/stages";
import type { StageProps } from "../types";
import LayoutPicker from "./LayoutPicker";
import type { ReportSection } from "./proposalAccept";
import SectionAi, { AcceptButton } from "./SectionAi";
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
import { useSectionProposal } from "./useSectionProposal";

/** A toast with "Cofnij". `undo` tells whether its change was saved. */
export type OfferUndo = (message: string, undo: () => Promise<boolean>) => void;

export default function SectionCard({
  section,
  index,
  parameterNames,
  onMove,
  onRemove,
  onPickImage,
  onReport,
  offerUndo,
  ...props
}: StageProps<"description"> & {
  section: DraftSection;
  index: number;
  parameterNames: string[];
  onMove(by: -1 | 1): void;
  onRemove(): void;
  onPickImage(element: number): void;
  onReport: ReportSection;
  offerUndo: OfferUndo;
}) {
  const { draft, photos, context, save } = props;
  const name = sectionName(section, draft.description);
  // "description" opens every section, a problem of one section only that one.
  const isListClosed = isFieldDisabled(props, "description");
  const isClosed = isFieldDisabled(props, `section:${section.id}`);
  const layout = section.row.elementsTypes.join(".");
  // What an earlier layout had no place for, until the stage is left.
  const spare = useRef<ReturnType<typeof changeLayout>["spare"]>([]);
  const ai = useSectionProposal(props, section, onReport);
  const proposed = ai.shown?.place === "field" ? ai.shown : null;

  const update = (change: (section: DraftSection) => DraftSection) =>
    save((current) => ({
      description: updateSection(current.description, section.id, change),
    }));

  const setLayout = (next: SectionLayout) => {
    const put = (row: DraftSection["row"], to: SectionLayout) => {
      const changed = changeLayout(row, to, spare.current);
      spare.current = changed.spare;
      return changed.row;
    };
    const before = layout as SectionLayout;
    const row = put(section.row, next);
    void update((current) => ({ ...current, row }));
    if (spare.current.some(({ type }) => type === "text"))
      // Only the layout: the text may have been changed since.
      offerUndo("Ten układ nie ma miejsca na cały tekst.", () =>
        update((current) => ({ ...current, row: put(current.row, before) })),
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
            {proposed && (
              <>
                <Badge variant="outline" className="gap-1">
                  <Sparkles aria-hidden className="size-3" />
                  Propozycja
                </Badge>
                <AcceptButton
                  data-accept={section.id}
                  data-field={`accept:${section.id}`}
                  aria-label={`Akceptuj: ${name}`}
                  aria-describedby={
                    proposed.warnings.length > 0 ? ai.warningsId : undefined
                  }
                  off={!ai.canAccept || ai.isBusy}
                  onClick={() => void ai.accept()}
                >
                  Akceptuj
                </AcceptButton>
              </>
            )}
            {!proposed && state === "written" && (
              <span className="flex items-center gap-1 text-sm">
                <Check aria-hidden className="size-4" />
                Tekst gotowy
              </span>
            )}
            {!proposed && state === "start" && (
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
              size="icon-sm"
              aria-label={`Przesuń wyżej: ${name}`}
              title={`Przesuń wyżej: ${name}`}
              disabled={isListClosed || index === 0}
              onClick={() => onMove(-1)}
              data-move
            >
              <ChevronUp />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Przesuń niżej: ${name}`}
              title={`Przesuń niżej: ${name}`}
              disabled={isListClosed || index === draft.description.length - 1}
              onClick={() => onMove(1)}
              data-move
            >
              <ChevronDown />
            </Button>
            {section.kind === "size" ? (
              <span
                className="flex size-8 items-center justify-center"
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
                size="icon-sm"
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
                  // biome-ignore lint/a11y/useSemanticElements: not a fieldset of a form, only a name for what the editor shows
                  <div
                    key={key}
                    className={cn(
                      "min-w-0",
                      proposed && ai.isBusy && "opacity-50",
                    )}
                    role="group"
                    aria-label={`${proposed ? "Propozycja" : "Tekst"}: ${name}`}
                    aria-describedby={
                      proposed && proposed.warnings.length > 0
                        ? ai.warningsId
                        : undefined
                    }
                    // An old proposal cannot be changed, and so accepted, while a new one is made.
                    inert={proposed !== null && ai.isBusy}
                  >
                    <TextBlock
                      section={section}
                      content={ai.fieldHtml ?? element.content ?? ""}
                      // The warnings of the proposal name the color themselves.
                      colors={proposed ? [] : draft.colors}
                      parameterNames={parameterNames}
                      onChange={(content) =>
                        ai.fieldHtml === null
                          ? void update((current) =>
                              setElement(current, at, { content }),
                            )
                          : ai.edit(content)
                      }
                      onChecked={() =>
                        void update(
                          ({ foreignSpecificationOf: _, ...current }) =>
                            current,
                        )
                      }
                      disabled={isClosed}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {ai.isOn && <SectionAi section={ai} label={name} />}
      </CardContent>
    </Card>
  );
}
