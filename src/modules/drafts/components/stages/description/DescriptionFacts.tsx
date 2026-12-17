"use client";

import { Trash2 } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import { Label } from "@/components/ui/label";
import { keepFocus } from "@/modules/drafts/components/card/focusField";
import type { AnsweredFact } from "@/modules/drafts/schemas";
import type { StageProps } from "../types";

export const MAX_ANSWER_LENGTH = 300;

/** "Ustalenia do opisu" (F4 spec §3): the answers that every text of AI gets. */
export default function DescriptionFacts({
  draft,
  save,
  disabled,
}: StageProps<"description">) {
  const id = useId();
  const facts = draft.descriptionFacts ?? [];
  if (facts.length === 0) return null;

  const change = (update: (current: AnsweredFact[]) => AnsweredFact[]) =>
    void save((current) => ({
      ...current,
      descriptionFacts: update(current.descriptionFacts ?? []),
    }));

  return (
    <section
      data-slot="description-facts"
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-2 rounded-xs border p-3"
    >
      <h2 id={`${id}-title`} className="text-sm font-medium">
        Ustalenia do opisu
      </h2>
      <ul className="flex flex-col gap-2">
        {facts.map(({ topic, answer }, at) => (
          <li key={topic} className="flex flex-wrap items-center gap-2 text-sm">
            {disabled ? (
              <span>
                {topic}: {answer ?? "nie wiem"}
              </span>
            ) : (
              <>
                <Label htmlFor={`${id}-${at}`} className="min-w-32">
                  {topic}:
                </Label>
                <Input
                  id={`${id}-${at}`}
                  value={answer ?? ""}
                  maxLength={MAX_ANSWER_LENGTH}
                  placeholder="nie wiem"
                  className="min-w-48 flex-1"
                  onChange={(event) => {
                    const { value } = event.target;
                    change((current) =>
                      current.map((fact) =>
                        fact.topic === topic
                          ? { topic, answer: value.trim() ? value : null }
                          : fact,
                      ),
                    );
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Usuń ustalenie: ${topic}`}
                  title={`Usuń ustalenie: ${topic}`}
                  onClick={() => {
                    change((current) =>
                      current.filter((fact) => fact.topic !== topic),
                    );
                    keepFocus('[data-slot="description-facts"] button');
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
