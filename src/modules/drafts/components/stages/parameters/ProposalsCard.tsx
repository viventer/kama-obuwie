"use client";

import { Check, CheckCheck, Pencil } from "lucide-react";
import { type ReactNode, useId } from "react";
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
import { availableProductFeatures } from "@/modules/catalog/constants";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
import PhotoImage from "@/modules/drafts/components/import/PhotoImage";
import type { StageField } from "@/modules/drafts/stages";
import type { DraftPhotoView } from "@/modules/drafts/types";
import type { ParameterValue } from "./categoryValues";
import ParameterControl from "./ParameterControl";

/** The key of the row of the features, which no parameter of Allegro has as its name. */
export const FEATURES_ROW = "features";

export type ProposalRow = {
  /** The name of the parameter, or `FEATURES_ROW`. */
  key: string;
  /** Null for the features. */
  parameter: AllegroProductParameter | null;
  text: string;
  /** Only while the person changes it: what the control shows. */
  editing?: { value: ParameterValue | string[] | undefined };
};

const proposalsWord = (count: number): string => {
  if (count === 1) return "propozycję";
  const isFew =
    [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100);
  return isFew ? "propozycje" : "propozycji";
};

/** What AI saw in the photos, next to those photos. Nothing here is saved until the person accepts it. */
export default function ProposalsCard({
  rows,
  photos,
  waiting,
  readOnly,
  onAccept,
  onAcceptAll,
  onEdit,
  onChange,
}: {
  rows: ProposalRow[];
  /** Of the first color, the same as AI gets. */
  photos: DraftPhotoView[];
  /** How many proposals "Zaakceptuj" takes. */
  waiting: number;
  readOnly: boolean;
  onAccept(key: string): void;
  onAcceptAll(): void;
  onEdit(key: string): void;
  onChange(row: ProposalRow, value: ParameterValue | string[]): void;
}) {
  const id = useId();
  if (rows.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Propozycje do sprawdzenia</h2>
        </CardTitle>
        {!readOnly && (
          <CardDescription>
            Porównaj ze zdjęciami. Zmieniona wartość jest od razu przyjęta.
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        <div className="grid grid-cols-4 gap-2 self-start md:grid-cols-2">
          {photos.map((photo) => (
            <div key={photo.id} className="aspect-square border">
              <PhotoImage url={photo.thumbUrl} file={undefined} />
            </div>
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col">
            {rows.map((row) => (
              <Row
                key={row.key}
                row={row}
                id={`${id}-${row.parameter?.id ?? FEATURES_ROW}`}
                readOnly={readOnly}
                onAccept={() => onAccept(row.key)}
                onEdit={() => onEdit(row.key)}
                onChange={(value) => onChange(row, value)}
              />
            ))}
          </div>
          {!readOnly && waiting > 0 && (
            <div>
              <Button type="button" variant="important" onClick={onAcceptAll}>
                <CheckCheck aria-hidden /> Zaakceptuj {waiting}{" "}
                {proposalsWord(waiting)}
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Row({
  row: { key, parameter, text, editing },
  id,
  readOnly,
  onAccept,
  onEdit,
  onChange,
}: {
  row: ProposalRow;
  id: string;
  readOnly: boolean;
  onAccept(): void;
  onEdit(): void;
  onChange(value: ParameterValue | string[]): void;
}) {
  const name = parameter?.name ?? "Cechy produktu";
  const field: StageField | undefined = parameter
    ? `parameter:${parameter.name}`
    : undefined;

  let control: ReactNode = <span className="text-sm">{text}</span>;
  if (editing && !readOnly)
    control = parameter ? (
      <ParameterControl
        id={id}
        parameter={parameter}
        value={editing.value}
        onChange={onChange}
        disabled={false}
      />
    ) : (
      <ToggleGroup
        type="multiple"
        variant="outline"
        size="sm"
        value={Array.isArray(editing.value) ? editing.value.map(String) : []}
        onValueChange={onChange}
        aria-label={name}
        className="flex-wrap justify-start py-1"
      >
        {availableProductFeatures.map((feature) => (
          <ToggleGroupItem key={feature} value={feature} className="px-3">
            {feature}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    );

  return (
    <div
      data-field={field}
      className="flex min-h-11 flex-wrap items-center gap-2 border-b py-1"
    >
      <Label
        htmlFor={editing && parameter ? id : undefined}
        className="w-36 shrink-0 flex-col items-start gap-0 text-sm font-normal text-muted-foreground"
      >
        {name}
        {parameter && !parameter.required && (
          <span className="text-xs">opcjonalny</span>
        )}
      </Label>
      <div className="min-w-40 flex-1">{control}</div>
      {!readOnly && (
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`Zmień: ${name}`}
            aria-expanded={editing !== undefined}
            title={`Zmień: ${name}`}
            onClick={onEdit}
          >
            <Pencil aria-hidden />
          </Button>
          <Button
            type="button"
            size="sm"
            data-accept={key}
            aria-label={`Przyjmij: ${name}`}
            title={`Przyjmij: ${name}`}
            onClick={onAccept}
          >
            <Check aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
