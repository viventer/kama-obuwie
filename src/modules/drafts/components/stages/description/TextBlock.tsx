"use client";

import { Info, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { findOtherColorName } from "@/modules/drafts/colors";
import type { DraftColor, DraftSection } from "@/modules/drafts/schemas";
import SectionText from "./SectionText";
import { specificationRows } from "./specification";

/** One text of a section, with what has to be said about it. */
export default function TextBlock({
  section,
  content,
  colors,
  parameterNames,
  onChange,
  onChecked,
  disabled,
}: {
  section: DraftSection;
  content: string;
  colors: DraftColor[];
  parameterNames: string[];
  onChange(content: string): void;
  /** "Sprawdzone" next to a foreign specification. */
  onChecked(): void;
  disabled: boolean;
}) {
  // The description is shared, so with more colors no name of one fits. No color is "own".
  const colorName =
    colors.length > 1
      ? findOtherColorName(
          content.replace(/<[^>]*>|&nbsp;/g, " "),
          { color: "" },
          colors,
        )
      : null;
  const foreign = section.foreignSpecificationOf
    ? specificationRows(content, parameterNames)
    : [];

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex aspect-[8/7] min-h-64 flex-col">
        <SectionText value={content} onChange={onChange} disabled={disabled} />
      </div>
      {section.promptId === "specification" && (
        <p className="text-sm text-muted-foreground">
          Zmienne: {"{kolor}"}, {"{rozmiar}"}, {"{długość wkładki}"}
        </p>
      )}
      {section.foreignSpecificationOf && (
        <Alert role="status" className="flex-wrap items-start">
          <TriangleAlert aria-hidden />
          <div className="min-w-0 grow">
            <p>
              W tym tekście jest specyfikacja modelu{" "}
              {section.foreignSpecificationOf}. Popraw ją albo usuń.
            </p>
            <ul className="list-disc pl-5">
              {foreign.map((row, index) => (
                <li key={index}>{row}</li>
              ))}
            </ul>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={onChecked}
          >
            Sprawdzone
          </Button>
        </Alert>
      )}
      {colorName && (
        <p className="flex items-start gap-1 text-sm">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />W tekście jest
          nazwa koloru „{colorName}”. Opis jest wspólny dla wszystkich kolorów.
        </p>
      )}
    </div>
  );
}
