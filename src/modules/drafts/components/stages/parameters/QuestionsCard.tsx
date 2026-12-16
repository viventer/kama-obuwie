"use client";

import { Check, Info } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
import { hasValue } from "@/modules/drafts/parameters";
import type { ParameterQuestion } from "@/modules/drafts/parametersProposal";
import type { ParameterValue } from "./categoryValues";
import ParameterControl from "./ParameterControl";

export type ListedQuestion = {
  parameter: AllegroProductParameter;
  question: ParameterQuestion;
  value: ParameterValue | undefined;
};

/** What AI could not see. An answer is the value of the field at once. */
export default function QuestionsCard({
  questions,
  readOnly,
  onAnswer,
}: {
  questions: ListedQuestion[];
  readOnly: boolean;
  onAnswer(listed: ListedQuestion, value: ParameterValue): void;
}) {
  if (questions.length === 0) return null;
  const left = questions.filter(({ value }) => !hasValue(value)).length;
  const isFew =
    [2, 3, 4].includes(left % 10) && ![12, 13, 14].includes(left % 100);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Potrzebne odpowiedzi</h2>
        </CardTitle>
        <CardDescription>
          {left > 0
            ? `AI nie ma pewności. ${isFew ? "Zostały" : "Zostało"} ${left} z ${questions.length}.`
            : "Wszystkie odpowiedzi są."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col">
        {questions.map((listed) => (
          <Question
            key={listed.parameter.id}
            listed={listed}
            readOnly={readOnly}
            onAnswer={(value) => onAnswer(listed, value)}
          />
        ))}
      </CardContent>
    </Card>
  );
}

function Question({
  listed: { parameter, question, value },
  readOnly,
  onAnswer,
}: {
  listed: ListedQuestion;
  readOnly: boolean;
  onAnswer(value: ParameterValue): void;
}) {
  const id = useId();
  const [isAsked, setIsAsked] = useState(false);
  const { name, text, required, candidates } = question;
  const isDone = hasValue(value);
  const chosen = isDone ? [value].flat().map(String) : [];
  const isMultiple = Boolean(parameter.restrictions?.multipleChoices);
  // The whole list shows without candidates, when asked for, and when the answer is not one of them.
  const showsList =
    candidates.length === 0 ||
    isAsked ||
    chosen.some((one) => !candidates.includes(one));
  const buttons = candidates.map((candidate) => (
    <ToggleGroupItem key={candidate} value={candidate} className="px-3">
      {candidate}
    </ToggleGroupItem>
  ));
  const group = {
    variant: "outline",
    size: "sm",
    "aria-labelledby": `${id}-question`,
    className: "flex-wrap justify-start",
  } as const;

  return (
    <div
      data-field={`parameter:${name}`}
      className="flex gap-3 border-b py-3 last:border-b-0"
    >
      {isDone ? (
        <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
      ) : (
        <Info
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
        />
      )}
      <div className="flex min-w-0 grow flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <Label
            id={`${id}-question`}
            htmlFor={showsList ? id : undefined}
            className="text-sm font-medium"
          >
            {text ?? name}
          </Label>
          <span className="text-sm text-muted-foreground">
            {[text ? name : null, required ? null : "opcjonalne"]
              .filter(Boolean)
              .join(", ")}
          </span>
          {isDone && <span className="sr-only">Odpowiedziane</span>}
        </div>
        {readOnly ? (
          <p className="text-sm text-muted-foreground">
            {isDone
              ? chosen.join(", ")
              : candidates.length > 0
                ? `Możliwe: ${candidates.join(", ")}`
                : "Brak odpowiedzi"}
          </p>
        ) : (
          <>
            {candidates.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {/* A list of chips would repeat them. */}
                {!(isMultiple && showsList) &&
                  (isMultiple ? (
                    <ToggleGroup
                      {...group}
                      type="multiple"
                      value={chosen}
                      onValueChange={onAnswer}
                    >
                      {buttons}
                    </ToggleGroup>
                  ) : (
                    <ToggleGroup
                      {...group}
                      type="single"
                      value={chosen[0] ?? ""}
                      onValueChange={onAnswer}
                    >
                      {buttons}
                    </ToggleGroup>
                  ))}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-expanded={showsList}
                  aria-label={`Inna wartość: ${name}`}
                  onClick={() => setIsAsked((is) => !is)}
                >
                  Inna wartość
                </Button>
              </div>
            )}
            {showsList && (
              <div
                className={
                  parameter.type === "dictionary" ? "max-w-lg" : "w-40"
                }
              >
                <ParameterControl
                  id={id}
                  parameter={parameter}
                  value={value}
                  // The list stays also when the answer chosen on it is one of the candidates.
                  onChange={(chosenValue) => {
                    setIsAsked(true);
                    onAnswer(chosenValue);
                  }}
                  disabled={false}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
