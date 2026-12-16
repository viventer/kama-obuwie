"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SingleSearchBox } from "@/modules/catalog/components/form/SingleSearchSelect";
import { availableProductFeatures } from "@/modules/catalog/constants";
import { isFieldDisabled } from "@/modules/drafts/stages";
import type { StageProps } from "../types";

const OTHER_INFO_LENGTH = 128;

/** What the model has besides the Allegro parameters: the producer, the features and a note. */
export default function ModelFieldsCard({
  draft,
  lists,
  save,
  disabled,
  only,
}: StageProps<"parameters">) {
  const id = useId();
  const router = useRouter();
  const [isReading, startReading] = useTransition();
  const { producers } = lists;
  const producer = draft.responsibleProducer;
  const isGone =
    !!producers && !!producer && !producers.some((p) => p.name === producer);
  // Features and the note are not fields a correction can point at.
  const isClosed = disabled || (only !== null && only !== "all");
  const names = [
    ...new Set([
      ...(producers ?? []).map(({ name }) => name),
      ...(producer ? [producer] : []),
    ]),
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Pozostałe dane</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div
          data-field="responsibleProducer"
          className="flex max-w-lg flex-col gap-2"
        >
          <Label htmlFor={`${id}-producer`}>Producent odpowiedzialny</Label>
          <SingleSearchBox
            id={`${id}-producer`}
            value={producer ?? ""}
            options={names.map((name) => ({ label: name, value: name }))}
            onChange={(value) =>
              void save((current) => ({
                ...current,
                responsibleProducer: value || undefined,
              }))
            }
            disabled={
              !producers ||
              isFieldDisabled({ disabled, only }, "responsibleProducer")
            }
            clearTitle="Wyczyść producenta"
          />
          {isGone && (
            <p className="text-sm text-muted-foreground">
              Tego producenta nie ma już na koncie Allegro. Oferty dostaną
              domyślnego producenta.
            </p>
          )}
          {!producers && (
            <Alert role="status" className="flex-wrap">
              <span className="grow">
                {producer
                  ? `Allegro nie podało listy producentów. Zostaje ${producer}, możesz pracować dalej.`
                  : "Allegro nie podało listy producentów."}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isReading}
                onClick={() => startReading(() => router.refresh())}
              >
                Spróbuj ponownie
              </Button>
            </Alert>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <span id={`${id}-features`} className="text-sm font-medium">
              Cechy produktu
            </span>
            <span className="text-sm text-muted-foreground">
              opcjonalne, pomagają w wyszukiwarce sklepu
            </span>
          </div>
          <ToggleGroup
            type="multiple"
            variant="outline"
            size="sm"
            value={draft.features}
            onValueChange={(features) =>
              void save((current) => ({ ...current, features }))
            }
            disabled={isClosed}
            aria-labelledby={`${id}-features`}
            className="flex-wrap justify-start"
          >
            {availableProductFeatures.map((feature) => (
              <ToggleGroupItem key={feature} value={feature} className="px-3">
                {feature}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex max-w-lg flex-col gap-2">
          <Label htmlFor={`${id}-other`}>Inne informacje</Label>
          <Textarea
            id={`${id}-other`}
            rows={3}
            maxLength={OTHER_INFO_LENGTH}
            value={draft.otherInfo ?? ""}
            disabled={isClosed}
            aria-describedby={`${id}-hint`}
            onChange={(event) => {
              const otherInfo = event.target.value;
              void save((current) => ({ ...current, otherInfo }));
            }}
          />
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            Opcjonalna notatka, widoczna tylko w panelu.{" "}
            {draft.otherInfo?.length ?? 0}/{OTHER_INFO_LENGTH}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
