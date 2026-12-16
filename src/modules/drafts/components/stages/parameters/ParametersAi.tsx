"use client";

import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { useRunAction } from "@/hooks/useRunAction";
import AiProposalBar from "@/modules/ai/components/AiProposalBar";
import { useAiProposal } from "@/modules/ai/hooks/useAiProposal";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
import {
  acceptParametersProposalAction,
  generateParametersAction,
} from "@/modules/drafts/actions";
import { hasValue } from "@/modules/drafts/parameters";
import {
  finishedVersion,
  type ParameterProposal,
  type ParameterQuestion,
  type ParametersProposal,
  readParametersProposal,
  recognizedNothing,
  selectAiPhotos,
} from "@/modules/drafts/parametersProposal";
import type { AiLimits, AiProposalView } from "@/server/ai/types";
import type { StageProps } from "../types";
import { type ParameterValue, valuesOf, withParameter } from "./categoryValues";
import ParametersCard from "./ParametersCard";
import ProposalsCard, { FEATURES_ROW, type ProposalRow } from "./ProposalsCard";
import QuestionsCard, { type ListedQuestion } from "./QuestionsCard";

const NOT_SAVED =
  "Nie zapisano ostatnich zmian, więc propozycja nie powstała. Zapisz je i spróbuj ponownie.";

/** For a category chosen after the page was read: its state comes with the first read. */
const emptyProposal = (subjectKey: string): AiProposalView => ({
  subjectKey,
  state: "NONE",
  versions: [],
  current: null,
  accepted: null,
  instruction: null,
});
const NO_LIMITS: AiLimits = {
  user: "OK",
  company: "OK",
  remainingUsd: null,
  resetsAt: { user: "", company: "" },
};
const NOTHING: ParametersProposal = {
  proposals: [],
  features: [],
  questions: [],
};

/** A proposal that the person is changing. It stays in its place until "Przyjmij". */
type Editing = { proposed: ParameterProposal["value"]; isChanged: boolean };

/**
 * Parameters with AI (F2): questions, the AI bar with the proposals, then the other fields. What waits is worked out
 * from the shown version and the draft; every value is saved by the autosave of the stage.
 */
export default function ParametersAi(
  props: StageProps<"parameters"> & {
    subjectKey: string;
    /** Required ones first. */
    definitions: AllegroProductParameter[];
    afterSave: RefObject<(categoryId: string | undefined) => void>;
  },
) {
  const { subjectKey, definitions, afterSave, ...stage } = props;
  const { draft, photos, ai, save, flush, setHint, disabled } = stage;
  const run = useRunAction();
  const known = ai?.proposals[subjectKey];
  const proposal = useAiProposal({
    subjectKey,
    initial: {
      proposal: known ?? emptyProposal(subjectKey),
      limits: ai?.limits ?? NO_LIMITS,
    },
    // The server reads the draft itself, so what waits for the autosave is saved first.
    generate: async (fix) =>
      (await flush())
        ? generateParametersAction({ draftId: draft.id, fix })
        : { ok: false, error: { code: "INVALID", message: NOT_SAVED } },
  });
  const readFirst = useEffectEvent(() => {
    if (!known) proposal.refresh();
  });
  useEffect(() => readFirst(), []);

  const version = proposal.selected;
  const reading = version
    ? readParametersProposal({
        output: version.output,
        parameters: definitions,
        draft,
      })
    : NOTHING;
  const values = valuesOf(draft.parameters);

  /** Answered here: it stays with its mark until the person leaves the stage. */
  const [answered, setAnswered] = useState<Record<string, ParameterQuestion>>(
    {},
  );
  const [editing, setEditing] = useState<Record<string, Editing>>({});
  /**
   * Changed in the card below while this version was shown. A required one that is cleared there does not jump to the
   * questions from under the hand.
   */
  const [kept, setKept] = useState<{ n?: number; names: string[] }>({
    names: [],
  });
  const keptNames = kept.n === version?.n ? kept.names : [];

  const rows: ProposalRow[] = definitions.flatMap((parameter) => {
    const { name } = parameter;
    const waiting = reading.proposals.find((other) => other.name === name);
    const edited = editing[name];
    const value = values[name];
    const shown = hasValue(value) ? value : waiting?.value;
    if (!waiting && !edited) return [];
    return [
      {
        key: name,
        parameter,
        text: shown === undefined ? "" : [shown].flat().join(", "),
        editing: edited && {
          value: hasValue(value)
            ? value
            : edited.isChanged
              ? undefined
              : edited.proposed,
        },
      },
    ];
  });
  const editedFeatures = editing[FEATURES_ROW];
  if (reading.features.length > 0 || editedFeatures) {
    const shown = draft.features.length > 0 ? draft.features : reading.features;
    rows.push({
      key: FEATURES_ROW,
      parameter: null,
      text: shown.join(", "),
      editing: editedFeatures && {
        value:
          draft.features.length > 0 || editedFeatures.isChanged
            ? draft.features
            : editedFeatures.proposed,
      },
    });
  }

  const questions: ListedQuestion[] = definitions.flatMap((parameter) => {
    const { name } = parameter;
    if (rows.some(({ key }) => key === name) || keptNames.includes(name))
      return [];
    const question =
      reading.questions.find((other) => other.name === name) ?? answered[name];
    return question ? [{ parameter, question, value: values[name] }] : [];
  });

  const above = new Set([
    ...rows.map(({ key }) => key),
    ...questions.map(({ question }) => question.name),
  ]);
  const waiting =
    reading.proposals.length + (reading.features.length > 0 ? 1 : 0);
  const isWaiting =
    waiting > 0 || questions.some(({ value }) => !hasValue(value));

  useEffect(() => {
    setHint(
      waiting > 0 && !disabled
        ? `Niezaakceptowane propozycje (${waiting}) nie zostaną zapisane.`
        : null,
    );
    return () => setHint(null);
  }, [waiting, disabled, setHint]);

  // ---------- The end of the work with a version ----------

  // Read after a save, when this render may be long gone.
  const latest = useRef({ draft, proposal });
  latest.current = { draft, proposal };
  // One call at a time. A save that ends meanwhile asks for one more look: the server may have been behind the screen.
  const acceptance = useRef({ isSending: false, isAskedAgain: false });
  async function acceptWhenFinished() {
    const state = acceptance.current;
    if (state.isSending) {
      state.isAskedAgain = true;
      return;
    }
    state.isSending = true;
    do {
      state.isAskedAgain = false;
      const { selected, accepted } = latest.current.proposal;
      if (!selected || accepted?.n === selected.n) break;
      const finished = finishedVersion({
        output: selected.output,
        parameters: definitions,
        draft: latest.current.draft,
      });
      if (!finished) break;
      const result = await run(
        acceptParametersProposalAction({ draftId: draft.id, n: selected.n }),
      );
      if (result) latest.current.proposal.refresh();
    } while (state.isAskedAgain);
    state.isSending = false;
  }
  // Also after the person left the stage, while the last change was still being saved.
  afterSave.current = (categoryId) => {
    if (categoryId === latest.current.draft.categoryId)
      void acceptWhenFinished();
  };

  // ---------- What the person does ----------

  const root = useRef<HTMLDivElement>(null);
  /** To the next proposal, after the last one to the bar. Before the row goes, so the focus never falls on the page. */
  const focusAfter = (key: string | null) => {
    const next = key
      ? rows[rows.findIndex((row) => row.key === key) + 1]?.key
      : undefined;
    root.current
      ?.querySelector<HTMLElement>(
        next
          ? `[data-accept="${CSS.escape(next)}"]`
          : '[data-slot="ai-proposal-bar"]',
      )
      ?.focus();
  };

  const stopEditing = (key: string) =>
    setEditing(({ [key]: _, ...rest }) => rest);

  const setValue = (
    parameter: AllegroProductParameter,
    value: ParameterValue,
  ) =>
    void save((current) => ({
      ...current,
      parameters: withParameter(current.parameters, parameter, value),
    }));

  /** Never over a field that somebody filled in meanwhile. */
  const acceptProposals = (
    proposals: ParameterProposal[],
    features: string[],
  ) =>
    void save((current) => {
      const filled = valuesOf(current.parameters);
      let { parameters } = current;
      for (const { name, value } of proposals) {
        const parameter = definitions.find((other) => other.name === name);
        if (parameter && !hasValue(filled[name]))
          parameters = withParameter(parameters, parameter, value);
      }
      return {
        ...current,
        parameters,
        features:
          features.length > 0 && current.features.length === 0
            ? features
            : current.features,
      };
    });

  const accept = (key: string) => {
    const isFeatures = key === FEATURES_ROW;
    // A value that the person cleared while changing it goes back to being a proposal.
    const isCleared =
      editing[key]?.isChanged &&
      (isFeatures ? draft.features.length === 0 : !hasValue(values[key]));
    if (!isCleared) focusAfter(key);
    stopEditing(key);
    const proposals = reading.proposals.filter(({ name }) => name === key);
    const features = isFeatures ? reading.features : [];
    // Nothing is left of a value that was changed here: it is saved already.
    if (!isCleared && (proposals.length > 0 || features.length > 0))
      acceptProposals(proposals, features);
  };

  const change = (
    { key, parameter }: ProposalRow,
    value: ParameterValue | string[],
  ) => {
    const isOneValue =
      parameter !== null && !parameter.restrictions?.multipleChoices;
    // One choice is done with at once. With many, the first one must not take the field away.
    if (isOneValue && hasValue(value)) {
      focusAfter(key);
      stopEditing(key);
    } else {
      setEditing((open) =>
        open[key]
          ? { ...open, [key]: { ...open[key], isChanged: true } }
          : open,
      );
    }
    if (parameter) setValue(parameter, value);
    else
      void save((current) => ({
        ...current,
        features: Array.isArray(value) ? value.map(String) : [],
      }));
  };

  const edit = (key: string) => {
    if (editing[key]) return stopEditing(key);
    const proposed =
      key === FEATURES_ROW
        ? reading.features
        : reading.proposals.find(({ name }) => name === key)?.value;
    if (proposed === undefined) return;
    setEditing((open) => ({
      ...open,
      [key]: { proposed, isChanged: false },
    }));
  };

  const firstColor = selectAiPhotos(
    { colors: draft.colors.slice(0, 1) },
    photos,
  );
  const isNothingSeen =
    version !== null &&
    proposal.state === "PROPOSAL" &&
    recognizedNothing({ output: version.output, parameters: definitions });
  const proposals =
    rows.length > 0 || isNothingSeen ? (
      <div className="flex flex-col gap-4">
        {isNothingSeen && (
          <p className="text-sm text-muted-foreground">
            AI nie rozpoznała niczego na zdjęciach. Wypełnij pola ręcznie albo
            napisz, co poprawić.
          </p>
        )}
        <ProposalsCard
          rows={rows}
          photos={firstColor.flatMap(
            (path) =>
              Object.values(photos).find(
                ({ thumbPath }) => thumbPath === path,
              ) ?? [],
          )}
          waiting={waiting}
          readOnly={disabled}
          onAccept={accept}
          onAcceptAll={() => {
            focusAfter(null);
            setEditing({});
            acceptProposals(reading.proposals, reading.features);
          }}
          onEdit={edit}
          onChange={change}
        />
      </div>
    ) : null;

  return (
    <div ref={root} className="flex flex-col gap-4">
      <QuestionsCard
        questions={questions}
        readOnly={disabled}
        onAnswer={({ parameter, question }, value) => {
          setAnswered((before) => ({ ...before, [question.name]: question }));
          setValue(parameter, value);
        }}
      />
      {disabled ? (
        proposals
      ) : (
        <AiProposalBar proposal={proposal} label="Uzupełnij z AI">
          {() => proposals}
        </AiProposalBar>
      )}
      <ParametersCard
        {...stage}
        title={isWaiting ? "Uzupełnione" : "Parametry"}
        definitions={definitions.filter(({ name }) => !above.has(name))}
        onTouch={(name) =>
          setKept({ n: version?.n, names: [...keptNames, name] })
        }
      />
    </div>
  );
}
