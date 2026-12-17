"use client";

import { CheckCheck, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Alert } from "@/components/ui/alert";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { sectionText } from "@/modules/drafts/description";
import type { StageProps } from "../types";
import {
  acceptProposedTexts,
  hasDescriptionAi,
  type SectionReport,
} from "./proposalAccept";
import { AcceptButton } from "./SectionAi";

/** AI for the whole description (F4): "Wygeneruj teksty", "Zaakceptuj wszystkie teksty" and what stands above them. */
export default function DescriptionAi({
  reports,
  ...stage
}: StageProps<"description"> & {
  /** By section id, only of the sections with AI. */
  reports: Record<string, SectionReport>;
}) {
  const { draft, setHint } = stage;
  const run = useRunAction();
  const { showToast } = useToast();
  /** How many texts are being accepted: the button stays until they are. */
  const [accepting, setAccepting] = useState<number | null>(null);
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const isOn = hasDescriptionAi(stage);
  // In the order of the sections on the screen.
  const sections = draft.description.flatMap(({ id }) => reports[id] ?? []);
  const waiting = sections.filter(({ isProposed }) => isProposed).length;
  const picks = sections.flatMap(({ sectionId, pick, handle }) =>
    pick ? [{ sectionId, ...pick, handle }] : [],
  );
  const canGenerateAll =
    !draft.description.some((section) => sectionText(section) === "written") &&
    sections.some(({ canGenerate }) => canGenerate) &&
    !sections.some(
      ({ isProposed, isBusy, isLimited }) => isProposed || isBusy || isLimited,
    );

  // With more than one to take, the button above takes them in one click.
  const canAcceptAll = picks.length > 1;
  useEffect(() => {
    setHint(
      isOn && waiting > 0
        ? `Niezaakceptowane propozycje (${waiting}) nie zostaną zapisane.${
            canAcceptAll
              ? " Przycisk „Zaakceptuj wszystkie teksty” zapisze je naraz."
              : ""
          }`
        : null,
    );
    return () => setHint(null);
  }, [isOn, waiting, canAcceptAll, setHint]);

  if (!isOn) return null;

  /** Each section on its own, so a failure or a limit of one does not stop the others (K1). */
  const generateAll = () => {
    // The button goes, so the focus moves to the first section that generates.
    sections.find(({ canGenerate }) => canGenerate)?.handle.current.focus();
    for (const { canGenerate, handle } of sections)
      if (canGenerate) handle.current.generate();
  };

  async function acceptAll() {
    if (accepting !== null) return;
    const asked = picks;
    setAccepting(asked.length);
    for (const { handle, n } of asked) handle.current.hold(n);
    const accepted = await acceptProposedTexts({
      picks: asked,
      stage,
      run,
      showToast,
      isShown,
      onRestored: (sectionIds) => {
        for (const { handle, sectionId, n } of asked)
          if (sectionIds.includes(sectionId)) handle.current.restore(n);
      },
    });
    // Before the button goes, so the focus never falls on the page. It goes also when nothing was accepted, because the
    // texts are in the sections already.
    if (document.activeElement?.getAttribute("data-accept") === "all") {
      const first =
        asked.find(({ sectionId }) => accepted.includes(sectionId)) ?? asked[0];
      first?.handle.current.focus();
    }
    for (const { handle, sectionId, n } of asked)
      handle.current.settle(n, accepted.includes(sectionId));
    setAccepting(null);
  }

  return (
    <>
      {!draft.doneStages.includes("parameters") && (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden />
          Najpierw uzupełnij Parametry, potem bierz się za Opis.
        </Alert>
      )}
      {canGenerateAll && (
        <Button type="button" onClick={generateAll}>
          <Sparkles aria-hidden />
          Wygeneruj teksty
        </Button>
      )}
      {(accepting !== null || picks.length > 0) && (
        <AcceptButton
          data-accept="all"
          off={accepting !== null}
          onClick={() => void acceptAll()}
        >
          <CheckCheck aria-hidden />
          Zaakceptuj wszystkie teksty ({accepting ?? picks.length})
        </AcceptButton>
      )}
    </>
  );
}
