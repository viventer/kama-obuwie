"use client";

import { useEffect, useRef, useState } from "react";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { activeLimit, isGenerating } from "@/modules/ai/hooks/proposalState";
import { touch } from "@/modules/ai/hooks/proposalsPoller";
import {
  type AiProposalControls,
  useAiProposal,
} from "@/modules/ai/hooks/useAiProposal";
import { useFirstRead } from "@/modules/ai/hooks/useFirstRead";
import {
  acceptDescriptionsAction,
  generateDescriptionAction,
} from "@/modules/drafts/actions";
import { sectionText } from "@/modules/drafts/description";
import {
  canRewrite,
  type DescriptionCommand,
  DescriptionVersionSchema,
  type DescriptionWarning,
  descriptionSubjectKey,
  descriptionWarnings,
  needsRequest,
  plainTextOf,
  sectionHtml,
  textContentOf,
} from "@/modules/drafts/descriptionProposal";
import type { DraftSection } from "@/modules/drafts/schemas";
import type { AiLimits, AiProposalView } from "@/server/ai/types";
import type { StageProps } from "../types";
import {
  acceptProposedTexts,
  hasDescriptionAi,
  offerTextUndo,
  type ReportSection,
  type SectionHandle,
  textStateOf,
  withText,
} from "./proposalAccept";
import { updateSection } from "./sections";

const NOT_SAVED =
  "Ostatnia zmiana nie jest zapisana, więc nie można przygotować propozycji. Zapisz ją i spróbuj ponownie.";

/** For a section added after the page was read: its state is "Brak". */
export const emptyProposal = (subjectKey: string): AiProposalView => ({
  subjectKey,
  state: "NONE",
  versions: [],
  current: null,
  accepted: null,
  instruction: null,
});
export const NO_LIMITS: AiLimits = {
  user: "OK",
  company: "OK",
  remainingUsd: null,
  resetsAt: { user: "", company: "" },
};

/** Fields generated or accepted in this tab: the state from the page read is older than they are. */
export const changedHere = new Set<string>();

/** A generation that the automat started: the field reads its state also when it is mounted again. */
export function markStarted(subjectKey: string): void {
  changedHere.add(subjectKey);
  touch(subjectKey);
}

export type ProposalPlace = "field" | "below";

export type ShownProposal = {
  n: number;
  html: string;
  place: ProposalPlace;
  warnings: DescriptionWarning[];
};

/**
 * AI of one section (F4): the instruction, the proposal and its acceptance. In the card and not below it, because an
 * unaccepted proposal of an empty section is shown in the text field itself.
 */
export function useSectionProposal(
  stage: StageProps<"description">,
  section: DraftSection,
  report: ReportSection,
) {
  const { draft, ai, save, flush } = stage;
  const sectionId = section.id;
  const subjectKey = descriptionSubjectKey(draft.id, sectionId);
  const content = textContentOf(section);
  const isOn = hasDescriptionAi(stage) && content !== null;
  const run = useRunAction();
  const { showToast } = useToast();

  // ---------- The instruction ----------

  /** "Popraw obecny tekst" is not saved in the draft: it is about the text that is there now. */
  const [isRewriting, setRewriting] = useState(false);
  const [remark, setRemark] = useState("");
  /** Null until typed: then the own instruction of the shown version comes back after a refresh (K11). */
  const [own, setOwn] = useState<string | null>(null);
  const rewritable = canRewrite(section);
  const command: DescriptionCommand =
    isRewriting && rewritable ? "rewrite" : (section.promptId ?? "own");

  // ---------- The proposal ----------

  /** The last call was a correction, which "Spróbuj ponownie" repeats as it was. */
  const askedToFix = useRef(false);
  const proposal = useAiProposal({
    subjectKey,
    initial: {
      proposal: ai?.proposals[subjectKey] ?? emptyProposal(subjectKey),
      limits: ai?.limits ?? NO_LIMITS,
    },
    // The server builds the input from the saved draft.
    async generate(fix) {
      changedHere.add(subjectKey);
      askedToFix.current = fix !== undefined;
      if (!(await flush()))
        return { ok: false, error: { code: "INVALID", message: NOT_SAVED } };
      return generateDescriptionAction({
        draftId: draft.id,
        sectionId,
        command,
        request: needsRequest(command) ? request : "",
        fix,
      });
    },
  });

  const isReading = useFirstRead(proposal, () => changedHere.has(subjectKey));

  const parsed = DescriptionVersionSchema.safeParse(proposal.selected?.output);
  const version = isOn && !isReading && parsed.success ? parsed.data : null;
  const n = proposal.selected?.n;

  const request =
    command === "rewrite"
      ? remark
      : (own ??
        (parsed.success && parsed.data.command === "own"
          ? parsed.data.request
          : ""));
  const isBlocked = needsRequest(command) && !request.trim();

  /** Changed by hand and not taken: emptied, or its save failed. */
  const [mine, setMine] = useState<{ n: number; html: string }>();
  const [accepting, setAccepting] = useState<{
    n: number;
    place: ProposalPlace;
  }>();
  const isAccepting = useRef(false);
  /** Accepted here: the next read of the field says the same. */
  const [takenN, setTakenN] = useState<number>();
  /** The proposal below was changed by hand: its editor stays until the focus leaves it. */
  const [editing, setEditing] = useState<{ n: number; before: string }>();
  const isEditing = editing !== undefined && editing.n === n;
  /**
   * A proposal once shown below stays there. Somebody who empties the text to write a new one would get the proposal
   * under the cursor, and the next letter would accept it.
   */
  const [belowN, setBelowN] = useState<number>();
  /** Taken back with "Cofnij": a proposal again, though the server still has it as accepted. */
  const [restoredN, setRestoredN] = useState<number>();

  const isTaken =
    n !== undefined &&
    n !== restoredN &&
    (n === takenN || n === proposal.accepted?.n);
  const state = sectionText(section);
  const versionHtml = version ? sectionHtml(version, draft) : "";

  let shown: ShownProposal | null = null;
  if (version && n !== undefined && (!isTaken || isEditing)) {
    const html = isEditing
      ? (content ?? "")
      : mine?.n === n
        ? mine.html
        : versionHtml;
    const place: ProposalPlace = isEditing
      ? "below"
      : accepting?.n === n
        ? accepting.place
        : belowN !== n &&
            (state === "empty" ||
              (state === "start" && version.command === "specification"))
          ? "field"
          : "below";
    if (place === "below" && belowN !== n) setBelowN(n);
    const requests = proposal.versions.flatMap(({ output, instruction }) => {
      const saved = DescriptionVersionSchema.safeParse(output);
      return [
        saved.success && saved.data.command !== "specification"
          ? saved.data.request
          : "",
        instruction ?? "",
      ].filter(Boolean);
    });
    shown = {
      n,
      html,
      place,
      warnings: descriptionWarnings(html, {
        draft,
        requests,
        currentText:
          version.command === "rewrite"
            ? isEditing
              ? editing.before
              : content
            : null,
      }),
    };
  }

  // ---------- Acceptance ----------

  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);
  const newestContent = useRef(content);
  newestContent.current = content;
  /** Holds the proposal and the bar, where the focus stays after the accept button is gone. */
  const root = useRef<HTMLDivElement>(null);
  const focusBar = () =>
    root.current
      ?.querySelector<HTMLElement>('[data-slot="ai-proposal-bar"]')
      ?.focus({ preventScroll: true });

  const hold = (version: number, place: ProposalPlace) => {
    isAccepting.current = true;
    setAccepting({ n: version, place });
  };

  const settle = (version: number, isAccepted: boolean) => {
    isAccepting.current = false;
    if (isAccepted) {
      setRestoredN(undefined);
      changedHere.add(subjectKey);
      setTakenN(version);
      proposal.refresh();
    }
    setAccepting(undefined);
  };

  async function accept() {
    if (!shown || isAccepting.current || !plainTextOf(shown.html)) return;
    const { n: version, html, place } = shown;
    hold(version, place);
    const accepted = await acceptProposedTexts({
      picks: [{ sectionId, n: version, html }],
      stage,
      run,
      showToast,
      isShown,
      onRestored: (sectionIds) => {
        if (sectionIds.includes(sectionId)) setRestoredN(version);
      },
    });
    // Before the button goes, so the focus never falls on the page. Without a save it goes too, when the text is in the
    // section already and the proposal moves below it.
    if (
      (accepted.length > 0 || place === "field") &&
      document.activeElement?.getAttribute("data-accept") === sectionId
    )
      focusBar();
    settle(version, accepted.length > 0);
  }

  const write = (html: string) =>
    save((current) => ({
      description: updateSection(current.description, sectionId, (other) =>
        withText(other, { content: html }),
      ),
    }));

  /** A change by hand is an acceptance too. It may go on for many letters, so the action waits for the save. */
  async function acceptTyped(
    version: number,
    html: string,
    place: ProposalPlace,
  ) {
    const previous = textStateOf(section);
    setTakenN(version);
    setRestoredN(undefined);
    if (place === "below") setEditing({ n: version, before: content ?? "" });
    newestContent.current = html;
    const isSaved = await write(html);
    // After the first pause in typing. It takes back everything typed until the click. Also when the save failed, because
    // the text from before is gone from the section.
    offerTextUndo({
      changes: [
        { sectionId, expected: () => newestContent.current ?? "", previous },
      ],
      save,
      showToast,
      isShown,
      onRestored: () => {
        setEditing(undefined);
        setRestoredN(version);
      },
    });
    if (isSaved) {
      const accepted = await run(
        acceptDescriptionsAction({
          draftId: draft.id,
          sections: [{ sectionId, n: version }],
        }),
      );
      if (accepted) {
        changedHere.add(subjectKey);
        proposal.refresh();
        return;
      }
    }
    // Still a proposal, with what was typed, so it can be taken again.
    setTakenN(undefined);
    setMine({ n: version, html: newestContent.current ?? html });
  }

  /** A change that the person made in the editor of the proposal. */
  function edit(html: string) {
    if (isEditing) {
      newestContent.current = html;
      void write(html);
      return;
    }
    if (!shown) return;
    // Typed while "Zastąp tekst" is saving: it is taken already, so this only changes the text.
    if (isAccepting.current) {
      setEditing({ n: shown.n, before: content ?? "" });
      newestContent.current = html;
      void write(html);
      return;
    }
    // An emptied editor is on the way to another text: nothing of the section is destroyed for it.
    if (!plainTextOf(html)) setMine({ n: shown.n, html });
    else void acceptTyped(shown.n, html, shown.place);
  }

  // ---------- The whole description ----------

  const isBusy = isGenerating(proposal.state);
  const isLimited = activeLimit(proposal.limits) !== null;

  const newestHandle: SectionHandle = {
    generate: () => {
      if (!isBlocked) proposal.generate();
    },
    hold: (version) => hold(version, "field"),
    settle,
    restore: setRestoredN,
    focus: focusBar,
    refresh: proposal.refresh,
  };
  const handle = useRef(newestHandle);
  handle.current = newestHandle;

  const pick =
    shown?.place === "field" &&
    shown.warnings.length === 0 &&
    !isBusy &&
    !accepting &&
    plainTextOf(shown.html)
      ? shown
      : null;
  const isProposed = shown !== null && !isTaken;
  const isWorking =
    isBusy || proposal.pending || isReading || accepting !== undefined;
  const canGenerate = !isBlocked;
  const pickN = pick?.n;
  const pickHtml = pick?.html;
  useEffect(() => () => report(sectionId, null), [sectionId, report]);
  useEffect(() => {
    report(
      sectionId,
      isOn
        ? {
            sectionId,
            isProposed,
            isBusy: isWorking,
            isLimited,
            canGenerate,
            pick:
              pickN === undefined || pickHtml === undefined
                ? null
                : { n: pickN, html: pickHtml },
            handle,
          }
        : null,
    );
  }, [
    isOn,
    isProposed,
    isWorking,
    isLimited,
    canGenerate,
    pickN,
    pickHtml,
    sectionId,
    report,
  ]);

  /**
   * For the bar. While the instruction lacks its text nothing is generated, but "Co poprawić?" still works, because a
   * correction keeps the instruction of the shown version (K13).
   */
  const requestField = useRef<HTMLInputElement>(null);
  const bar: AiProposalControls =
    n !== undefined && n === restoredN && proposal.state === "ACCEPTED"
      ? { ...proposal, state: "PROPOSAL" }
      : proposal;
  const controls: AiProposalControls = isReading
    ? { ...bar, pending: true }
    : !isBlocked || (bar.state === "ERROR" && askedToFix.current)
      ? bar
      : bar.state === "PROPOSAL"
        ? { ...bar, regenerate: () => requestField.current?.focus() }
        : { ...bar, pending: true };

  const choose = (value: DescriptionCommand) => {
    setRewriting(value === "rewrite");
    if (value === "rewrite") return;
    const promptId = value === "own" ? undefined : value;
    if (promptId === section.promptId) return;
    void save((current) => ({
      description: updateSection(
        current.description,
        sectionId,
        ({ promptId: _, ...other }) =>
          promptId ? { ...other, promptId } : other,
      ),
    }));
  };

  return {
    sectionId,
    isOn,
    command,
    rewritable,
    choose,
    request,
    setRequest: command === "rewrite" ? setRemark : setOwn,
    requestField,
    controls,
    shown,
    /**
     * What the text field shows in place of the text of the section. Not while it is being accepted: the text is in the
     * section by then, and typing changes it like any other.
     */
    fieldHtml: shown?.place === "field" && !accepting ? shown.html : null,
    isBusy,
    isAccepting: accepting !== undefined,
    /** False while it saves, and for an emptied editor, which has nothing to take. */
    canAccept:
      accepting === undefined && shown !== null && !!plainTextOf(shown.html),
    isEditing,
    endEditing: () => setEditing(undefined),
    accept,
    edit,
    root,
    warningsId: `${subjectKey}-warnings`,
  };
}

export type SectionProposal = ReturnType<typeof useSectionProposal>;
