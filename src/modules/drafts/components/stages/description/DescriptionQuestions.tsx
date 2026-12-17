"use client";

import { Info, LoaderCircle, Sparkles } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/admin/ui/toggle-group";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { keepFocus } from "@/modules/drafts/components/card/focusField";
import type { DescriptionQuestion } from "@/modules/drafts/descriptionProposal";
import type { AnsweredFact } from "@/modules/drafts/schemas";
import type { StageProps } from "../types";
import { MAX_ANSWER_LENGTH } from "./DescriptionFacts";
import type { SectionReport } from "./proposalAccept";
import { useDescriptionQuestions } from "./useDescriptionQuestions";

const UNKNOWN = "Nie wiem";

/** "Pytania przed pisaniem" (F4 spec §3), above the sections. */
export default function DescriptionQuestions({
  reports,
  ...stage
}: StageProps<"description"> & {
  reports: Record<string, SectionReport>;
}) {
  const { isGenerating, hasFailed, questions, writesTexts, answer } =
    useDescriptionQuestions(stage, reports);

  if (isGenerating)
    return (
      <p
        role="status"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        AI przygotowuje pytania do opisu…
      </p>
    );
  if (hasFailed)
    return (
      <p className="text-sm text-muted-foreground">
        Nie udało się przygotować pytań. Teksty powstają bez nich.
      </p>
    );
  if (questions.length === 0) return null;
  return (
    <QuestionsForm
      questions={questions}
      readOnly={stage.disabled}
      writesTexts={writesTexts}
      onAnswer={(answers) => {
        void answer(answers);
        // The form goes with its button, and the answers show below.
        keepFocus('[data-slot="description-facts"] input');
      }}
    />
  );
}

function QuestionsForm({
  questions,
  readOnly,
  writesTexts,
  onAnswer,
}: {
  questions: DescriptionQuestion[];
  readOnly: boolean;
  writesTexts: boolean;
  onAnswer(answers: AnsweredFact[]): void;
}) {
  /** By topic. Nothing chosen or written means "nie wiem". */
  const [values, setValues] = useState<Record<string, string>>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onAnswer(
      questions.map(({ topic }) => {
        const value = values[topic]?.trim();
        return { topic, answer: value && value !== UNKNOWN ? value : null };
      }),
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Pytania przed pisaniem</h2>
        </CardTitle>
        <CardDescription>
          Odpowiedzi zmienią zalety i opis sprzedażowy. Czego nie wiesz, tego AI
          nie użyje.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <div className="flex flex-col">
            {questions.map((question) => (
              <Question
                key={question.topic}
                question={question}
                value={values[question.topic] ?? ""}
                readOnly={readOnly}
                onChange={(value) =>
                  setValues((current) => ({
                    ...current,
                    [question.topic]: value,
                  }))
                }
              />
            ))}
          </div>
          {!readOnly && (
            <Button type="submit" className="self-start">
              {writesTexts && <Sparkles aria-hidden />}
              {writesTexts ? "Zapisz i generuj" : "Zapisz"}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function Question({
  question: { topic, text, kind, options },
  value,
  readOnly,
  onChange,
}: {
  question: DescriptionQuestion;
  value: string;
  readOnly: boolean;
  onChange(value: string): void;
}) {
  const id = useId();
  const choices = kind === "YES_NO" ? ["Tak", "Nie"] : options;
  const isOpen = kind === "OPEN";

  return (
    <div className="flex gap-3 border-b py-3 last:border-b-0">
      <Info
        aria-hidden
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
      />
      <div className="flex min-w-0 grow flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <Label
            id={`${id}-question`}
            htmlFor={isOpen && !readOnly ? id : undefined}
            className="text-sm font-medium"
          >
            {text}
          </Label>
          <span className="text-sm text-muted-foreground">{topic}</span>
        </div>
        {readOnly ? (
          !isOpen && (
            <p className="text-sm text-muted-foreground">
              Możliwe: {choices.join(", ")}
            </p>
          )
        ) : isOpen ? (
          <Input
            id={id}
            value={value}
            maxLength={MAX_ANSWER_LENGTH}
            placeholder="Puste pole: nie wiem"
            onChange={(event) => onChange(event.target.value)}
          />
        ) : (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-labelledby={`${id}-question`}
            className="flex-wrap justify-start"
            value={value}
            onValueChange={onChange}
          >
            {[...choices, UNKNOWN].map((choice) => (
              <ToggleGroupItem key={choice} value={choice} className="px-3">
                {choice}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </div>
    </div>
  );
}
