"use client";

import {
  Check,
  CircleHelp,
  Info,
  ListChecks,
  Pencil,
  Sparkles,
  User,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import { useFocusRequest } from "@/modules/customer-service/hooks/useFocusRequest";
import type { ReplyDraft } from "@/modules/customer-service/hooks/useReplyDraft";
import type {
  ThreadAnswer,
  ThreadTab,
} from "@/modules/customer-service/schemas";
import type { ReplyVersionDetails } from "@/modules/customer-service/types";
import { ACCENT } from "./styles";

const Line = ({
  icon,
  className = "",
  children,
}: {
  icon: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) => (
  <p
    className={`flex items-start gap-1.5 text-[0.8125rem] leading-5 text-muted-foreground [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 ${className}`}
  >
    {icon}
    <span>{children}</span>
  </p>
);

const LinkButton = ({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="rounded-xs text-[0.8125rem] text-foreground underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-offset-2"
  >
    {children}
  </button>
);

/** Questions of AI: nothing is generated before the person has answered (K20 is the same for the variant). */
function Questions({
  draft,
  questions,
  note,
  previous,
  onManual,
}: {
  draft: ReplyDraft;
  questions: { question: string; example: string }[];
  note: string;
  previous: { question: string; answer: string }[] | null;
  onManual: () => void;
}) {
  const [answers, setAnswers] = useState(() =>
    questions.map(
      ({ question }) =>
        previous?.find((item) => item.question === question)?.answer ?? "",
    ),
  );
  const [isInvalid, setIsInvalid] = useState(false);
  const missing = answers.some((answer) => answer.trim() === "");

  function submit() {
    if (missing) {
      setIsInvalid(true);
      return;
    }
    draft.answerQuestions(
      questions.map(
        ({ question }, index): ThreadAnswer => ({
          question,
          answer: answers[index].trim(),
        }),
      ),
    );
  }

  return (
    <fieldset
      aria-labelledby="questions-title"
      className="min-w-0 space-y-2 border-0 p-0"
    >
      <p className="flex items-center gap-2 text-sm font-medium">
        <CircleHelp aria-hidden className={`size-4 ${ACCENT}`} />
        <span id="questions-title">
          AI potrzebuje odpowiedzi, zanim przygotuje tekst
        </span>
      </p>
      <p className="text-sm text-muted-foreground">Powód: {note}.</p>
      {questions.map(({ question, example }, index) => (
        <div key={question} className="space-y-1">
          <label htmlFor={`question-${index}`} className="text-sm font-medium">
            {question}
          </label>
          <Input
            id={`question-${index}`}
            data-focus={index === 0 ? "question" : undefined}
            placeholder={`np. ${example}`}
            value={answers[index]}
            maxLength={500}
            aria-invalid={isInvalid && answers[index].trim() === ""}
            aria-describedby={
              isInvalid && missing ? "questions-error" : undefined
            }
            onChange={(event) =>
              setAnswers((current) =>
                current.map((answer, at) =>
                  at === index ? event.target.value : answer,
                ),
              )
            }
          />
        </div>
      ))}
      {isInvalid && missing && (
        <p
          id="questions-error"
          role="alert"
          className="text-[0.8125rem] text-destructive"
        >
          Odpowiedz na każde pytanie. Jeśli nie wiesz, wpisz „nie wiem”.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="important" onClick={submit}>
          <Sparkles aria-hidden />
          Przygotuj odpowiedź
        </Button>
        <Button type="button" variant="ghost" onClick={onManual}>
          <Pencil aria-hidden />
          Napisz bez AI
        </Button>
      </div>
    </fieldset>
  );
}

/**
 * What the bar of F0 draws above its controls: the version that is shown. For a reply it is the name of the template and
 * where the choice comes from; for questions the form; for a choice of the variant the names only (K20: no text before).
 */
export default function ProposalContent({
  draft,
  details,
  tab,
  answers,
  onManual,
}: {
  draft: ReplyDraft;
  details: ReplyVersionDetails | null;
  tab: ThreadTab;
  answers: { question: string; answer: string }[] | null;
  onManual: () => void;
}) {
  const { answer } = draft;
  const focus = useFocusRequest();
  if (!answer) return null;

  /** The field is emptied and the person lands on the first thing to choose, as in mockup D. */
  const goBack = (kind: "VARIANT_CHOICE" | "QUESTIONS") => {
    if (draft.goBackTo(kind))
      focus(kind === "QUESTIONS" ? "question" : "variant");
  };

  if (answer.kind === "QUESTIONS")
    return (
      <Questions
        key={answer.questions.map(({ question }) => question).join("|")}
        draft={draft}
        questions={answer.questions}
        note={answer.note.replace(/\.$/, "")}
        previous={answers}
        onManual={onManual}
      />
    );

  const template = details?.template ?? null;
  const header = (
    <p className="flex flex-wrap items-center gap-x-2 text-sm">
      <span className={`inline-flex items-center gap-1 font-medium ${ACCENT}`}>
        <Sparkles aria-hidden className="size-4" />
        Propozycja AI
      </span>
      {template ? (
        <>
          <span>
            Szablon {template.id}: {template.name}
          </span>
          {answer.kind === "REPLY" && details?.variant && (
            <>
              <span aria-hidden className="text-muted-foreground">
                ›
              </span>
              <span>
                Wariant {details.variant.id}: {details.variant.name}
              </span>
            </>
          )}
        </>
      ) : (
        <span className="rounded-xs border px-1.5 text-xs">Bez szablonu</span>
      )}
    </p>
  );

  if (answer.kind === "VARIANT_CHOICE")
    return (
      <div className="space-y-2">
        {header}
        <Line icon={<ListChecks aria-hidden />}>
          <b>Wybierz wariant:</b>{" "}
          {(details?.basis ?? answer.note)
            .replace(/\. Wybierz wariant$/, "")
            .replace(/\.$/, "")}
          . Tekst przygotujemy po wyborze.
        </Line>
        <fieldset className="space-y-1 border-0 p-0">
          <legend className="sr-only">Wariant odpowiedzi</legend>
          {(details?.variantOptions ?? []).map((variant, index) => (
            <label
              key={variant.id}
              className="flex cursor-pointer items-center gap-2 rounded-xs border px-3 py-1.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 hover:bg-foreground/10"
            >
              <input
                type="radio"
                name={`variant-${draft.threadId}`}
                value={variant.id}
                data-focus={index === 0 ? "variant" : undefined}
                disabled={draft.control.pending}
                onChange={() => draft.chooseVariant(variant.id)}
              />
              <b className="font-medium">
                {variant.id}: {variant.name}
              </b>
            </label>
          ))}
        </fieldset>
        <Button type="button" variant="ghost" onClick={onManual}>
          <Pencil aria-hidden />
          Napisz bez AI
        </Button>
      </div>
    );

  const isFromHuman = details?.variantSource === "HUMAN";
  const isFromAnswers = answers !== null && !isFromHuman;
  return (
    <div className="space-y-1.5">
      {header}
      {isFromHuman && details?.variant ? (
        <Line icon={<User aria-hidden />}>
          <b>Wybrany przez Ciebie: {details.variant.id}.</b>{" "}
          <LinkButton onClick={() => goBack("VARIANT_CHOICE")}>
            Zmień wariant
          </LinkButton>
        </Line>
      ) : isFromAnswers ? (
        <>
          <Line icon={<CircleHelp aria-hidden />}>
            <b>Z Twoich odpowiedzi.</b>{" "}
            <LinkButton onClick={() => goBack("QUESTIONS")}>
              Zmień odpowiedzi
            </LinkButton>
          </Line>
          <dl className="rounded-xs border bg-background/40 px-3 py-1.5 text-[0.8125rem]">
            {answers.map((item) => (
              <div key={item.question}>
                <dt className="text-muted-foreground">{item.question}</dt>
                <dd className="mb-1 font-medium">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <Line icon={template ? <Check aria-hidden /> : <Info aria-hidden />}>
          {details?.basis ?? answer.note}
          {tab === "CLAIMS"
            ? ". Decyzję i jej wiadomość przygotujesz w „Uznaj reklamację”."
            : ""}
        </Line>
      )}
    </div>
  );
}
