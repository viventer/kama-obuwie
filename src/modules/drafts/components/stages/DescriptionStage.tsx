"use client";

import { Download, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/hooks/useToast";
import { allegroParametersToSkip } from "@/modules/catalog/constants";
import {
  sectionImages,
  sectionName,
  sectionText,
} from "@/modules/drafts/description";
import type { DraftSection } from "@/modules/drafts/schemas";
import { isFieldDisabled } from "@/modules/drafts/stages";
import { keepFocus } from "../card/focusField";
import DescriptionAi from "./description/DescriptionAi";
import DescriptionFacts from "./description/DescriptionFacts";
import DescriptionQuestions from "./description/DescriptionQuestions";
import ImportDialog, { type ImportSource } from "./description/ImportDialog";
import { importDescription } from "./description/importDescription";
import PhotoNumberDialog from "./description/PhotoNumberDialog";
import {
  hasDescriptionAi,
  type ReportSection,
  type SectionReport,
} from "./description/proposalAccept";
import SectionCard, { type OfferUndo } from "./description/SectionCard";
import {
  moveSection,
  newSection,
  setElement,
  titleSection,
  updateSection,
} from "./description/sections";
import type { StageProps } from "./types";

export default function DescriptionStage(props: StageProps<"description">) {
  const { draft, photos, lists, parameters, save, reportProposed } = props;
  const sections = draft.description;
  const { showToast } = useToast();
  const isClosed = isFieldDisabled(props, "description");
  const [picking, setPicking] = useState<{ id: string; element: number }>();
  const [isImporting, setImporting] = useState(false);
  /** The last import, until the stage is left. */
  const [imported, setImported] = useState<{
    from: string;
    before: DraftSection[];
  }>();
  // What AI of each section has to say to the buttons above them.
  const [reports, setReports] = useState<Record<string, SectionReport>>({});
  const report = useCallback<ReportSection>(
    (sectionId, next) => {
      // While it reads, generates or accepts the card keeps what it knew. A section that is gone reports nothing.
      if (next && !next.isBusy) reportProposed(sectionId, next.isProposed);
      setReports((current) => {
        if (next) return { ...current, [sectionId]: next };
        if (!(sectionId in current)) return current;
        const { [sectionId]: _, ...others } = current;
        return others;
      });
    },
    [reportProposed],
  );

  const parameterNames = (
    parameters?.categoryId === draft.categoryId
      ? (parameters?.parameters ?? [])
      : []
  )
    .map(({ name }) => name)
    .filter((name) => !allegroParametersToSkip.includes(name));

  const change = (update: (current: DraftSection[]) => DraftSection[]) =>
    save((current) => ({ description: update(current.description) }));

  /** An undo can come after the card was closed, so say when nothing was saved. */
  const offerUndo: OfferUndo = (message, undo) =>
    showToast(message, "default", undefined, {
      label: "Cofnij",
      onClick: () =>
        void undo().then((isSaved) => {
          if (!isSaved)
            showToast(
              "Nie zapisano cofnięcia. Otwórz model i sprawdź opis.",
              "error",
            );
        }),
    });

  const insert = (at: number, section: DraftSection) =>
    change((current) => [
      ...current.slice(0, at),
      section,
      ...current.slice(at),
    ]);

  const move = (id: string, by: -1 | 1) => {
    void change((current) => moveSection(current, id, by));
    keepFocus(`[data-section="${id}"] [data-move]:enabled`);
    offerUndo("Przesunięto sekcję.", () =>
      change((current) => moveSection(current, id, by === 1 ? -1 : 1)),
    );
  };

  const remove = (section: DraftSection, at: number) => {
    void change((current) => current.filter(({ id }) => id !== section.id));
    const neighbour = sections[at + 1] ?? sections[at - 1];
    keepFocus(`[data-section="${neighbour?.id}"] [data-move]:enabled`);
    offerUndo("Usunięto sekcję.", () => insert(at, section));
  };

  const runImport = ({ name, rows }: ImportSource) => {
    const next = importDescription({
      rows,
      current: sections,
      source: name,
      parameterNames,
      newId: () => crypto.randomUUID(),
    });
    setImported({ from: name, before: sections });
    setImporting(false);
    void change(() => next);
  };

  const restore = () => {
    if (!imported) return;
    void change(() => imported.before);
    setImported(undefined);
  };

  // Also in a read only card, there without controls.
  const hasAnswers = hasDescriptionAi({ ...props, disabled: false });

  const picked = sections.find(({ id }) => id === picking?.id);
  const replaces = sections.some(
    (section) =>
      sectionText(section) === "written" ||
      sectionImages(section).some(Boolean),
  );

  return (
    <>
      {imported && (
        <Alert role="status" className="flex-wrap">
          <span className="grow">
            Opis z modelu {imported.from}. Tytuł, specyfikacja i rozmiarówka nie
            są importowane, bo dotyczą tego buta. Sprawdź teksty i zdjęcia.
          </span>
          <Button
            type="button"
            variant="outline"
            disabled={isClosed}
            onClick={restore}
          >
            Przywróć poprzedni
          </Button>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <DescriptionAi {...props} reports={reports} />
        <Button
          type="button"
          variant="outline"
          disabled={isClosed}
          onClick={() => setImporting(true)}
        >
          <Download aria-hidden />
          Importuj opis z innego modelu
        </Button>
      </div>

      {hasAnswers && (
        <>
          <DescriptionQuestions {...props} reports={reports} />
          <DescriptionFacts {...props} />
        </>
      )}

      <div data-field="description" className="flex flex-col gap-1">
        {sections.map((section, index) => (
          <div
            key={section.id}
            data-section={section.id}
            className="flex flex-col gap-1"
          >
            <div className="flex justify-center">
              <Button
                type="button"
                variant="ghost"
                aria-label={
                  index === 0
                    ? "Wstaw sekcję na początku"
                    : `Wstaw sekcję pod: ${sectionName(sections[index - 1], sections)}`
                }
                disabled={isClosed}
                onClick={() =>
                  void insert(index, newSection(crypto.randomUUID()))
                }
              >
                <Plus aria-hidden />
                Wstaw sekcję
              </Button>
            </div>
            <SectionCard
              {...props}
              section={section}
              index={index}
              parameterNames={parameterNames}
              onMove={(by) => move(section.id, by)}
              onRemove={() => remove(section, index)}
              onPickImage={(element) => setPicking({ id: section.id, element })}
              onReport={report}
              offerUndo={offerUndo}
            />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isClosed}
          onClick={() =>
            void insert(sections.length, newSection(crypto.randomUUID()))
          }
        >
          <Plus aria-hidden />
          Dodaj sekcję
        </Button>
        {!sections.some(({ kind }) => kind === "title") && (
          <Button
            type="button"
            variant="outline"
            disabled={isClosed}
            onClick={() => void insert(0, titleSection(crypto.randomUUID()))}
          >
            <Plus aria-hidden />
            Przywróć tytuł oferty
          </Button>
        )}
      </div>

      {picking && picked && (
        <PhotoNumberDialog
          chosen={picked.row.elements[picking.element]?.image ?? ""}
          colors={draft.colors}
          photos={photos}
          sections={sections}
          onClose={() => setPicking(undefined)}
          onChoose={(image) => {
            void change((current) =>
              updateSection(current, picking.id, (section) =>
                setElement(section, picking.element, { image }),
              ),
            );
            setPicking(undefined);
          }}
        />
      )}
      {isImporting && (
        <ImportDialog
          draftId={draft.id}
          categories={lists.categories}
          replaces={replaces}
          onImport={runImport}
          onClose={() => setImporting(false)}
        />
      )}
    </>
  );
}
