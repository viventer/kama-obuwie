"use client";

import { CircleCheck, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TAB_LABELS } from "@/modules/customer-service/templateFields";
import type { ReplyTemplateView } from "@/modules/customer-service/types";
import { whenOf } from "../indicator/time";
import { type EditorVariant, selectionLabel, statisticsOf } from "./logic";
import VariantEditor from "./VariantEditor";

export type EditorTemplate = Omit<ReplyTemplateView, "variants"> & {
  variants: EditorVariant[];
};

type VariantRef = { templateId: string; variantId: string };

/** Only the preview page opens the screen in a state other than the list. */
export type ReplyTemplatesStart = {
  editing: (VariantRef & { text: string; showProblem: boolean }) | null;
  saved: VariantRef | null;
};

const refKey = ({ templateId, variantId }: VariantRef) =>
  `${templateId}-${variantId}`;

function Statistics({ variant }: { variant: EditorVariant }) {
  const stats = statisticsOf(variant.statistics);
  if (!stats.sent)
    return (
      <span className="text-muted-foreground">jeszcze nic nie wysłano</span>
    );
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden
        className="h-1.5 w-20 overflow-hidden rounded-full bg-foreground/15"
      >
        <span
          className="block h-full bg-success"
          style={{ width: `${stats.share}%` }}
        />
      </span>
      {stats.text}
    </span>
  );
}

/**
 * "Ustawienia › Szablony odpowiedzi" (spec §3.7, mockup D): every template with its variants, who chooses each one, the
 * statistics since its last change and the editor of one variant at a time.
 */
export default function ReplyTemplatesScreen({
  templates,
  now,
  start,
}: {
  templates: EditorTemplate[];
  /** The time the dates are told from; the page passes the server's, the preview page a fixed one. */
  now: number;
  start?: ReplyTemplatesStart;
}) {
  const [editing, setEditing] = useState(start?.editing ?? null);
  const [saved, setSaved] = useState(start?.saved ?? null);
  // After the editor closes, the focus goes back to the "Edytuj" button of its variant.
  const returnFocus = useRef<string | null>(null);

  useEffect(() => {
    if (editing || !returnFocus.current) return;
    document.getElementById(`edit-${returnFocus.current}`)?.focus();
    returnFocus.current = null;
  }, [editing]);

  const close = (ref: VariantRef) => {
    returnFocus.current = refKey(ref);
    setEditing(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="mb-1 text-sm text-muted-foreground">Ustawienia</p>
        <h1 className="text-2xl leading-8 font-medium">Szablony odpowiedzi</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Szablony, z których AI składa propozycje. Wariant wybierają dane albo
          człowiek, nigdy AI. Statystyka liczy wysłane odpowiedzi od ostatniej
          zmiany wariantu: bez zmian, poprawione, napisane od nowa. Edytują
          ADMIN i VERIFIED.
        </p>
      </header>

      {saved ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xs border p-3 text-sm"
        >
          <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
          Zapisano wariant {saved.variantId}. Nowe propozycje użyją nowego
          tekstu, a statystyka liczy się od teraz.
        </p>
      ) : null}

      {templates.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nie ma jeszcze żadnych szablonów.
        </p>
      ) : null}

      {templates.map((template) => (
        <Card key={template.id} className="gap-3 py-4">
          <CardHeader className="gap-1">
            <CardTitle className="text-base">
              <h2>
                {template.id}. {template.name}
              </h2>
            </CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {template.tabs.map((tab) => (
                <Badge key={tab} variant="outline">
                  {TAB_LABELS[tab]}
                </Badge>
              ))}
              <span>
                · Kiedy użyć: {template.description} · Zmiana szablonu:{" "}
                {template.changed.by.name}, {whenOf(template.changed.at, now)}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Wariant</TableHead>
                  <TableHead>Kto wybiera</TableHead>
                  <TableHead>Od ostatniej zmiany wariantu</TableHead>
                  <TableHead>Poprawione</TableHead>
                  <TableHead>Od nowa</TableHead>
                  <TableHead>
                    <span className="sr-only">Akcje</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {template.variants.map((variant) => {
                  const ref = {
                    templateId: template.id,
                    variantId: variant.id,
                  };
                  const isEditing =
                    editing?.templateId === ref.templateId &&
                    editing.variantId === ref.variantId;
                  return (
                    <VariantRows
                      key={variant.id}
                      variant={variant}
                      now={now}
                      justSaved={
                        saved?.templateId === ref.templateId &&
                        saved.variantId === ref.variantId
                      }
                      editButtonId={`edit-${refKey(ref)}`}
                      isEditing={isEditing}
                      onEdit={() => {
                        setSaved(null);
                        setEditing({
                          ...ref,
                          text: variant.text,
                          showProblem: false,
                        });
                      }}
                    >
                      {isEditing ? (
                        <VariantEditor
                          template={template}
                          variant={variant}
                          initialText={editing.text}
                          showProblemAtStart={editing.showProblem}
                          onSaved={() => {
                            setSaved(ref);
                            close(ref);
                          }}
                          onCancel={() => close(ref)}
                        />
                      ) : null}
                    </VariantRows>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function VariantRows({
  variant,
  now,
  justSaved,
  editButtonId,
  isEditing,
  onEdit,
  children,
}: {
  variant: EditorVariant;
  now: number;
  justSaved: boolean;
  editButtonId: string;
  isEditing: boolean;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  const { statistics } = variant;
  return (
    <>
      <TableRow>
        <TableCell className="w-1/3 whitespace-normal">
          <b className="font-medium">
            {variant.id}: {variant.name}
          </b>
          {justSaved ? (
            <Badge className="ml-2">
              <CircleCheck aria-hidden />
              zapisano
            </Badge>
          ) : null}
          <br />
          <span className="text-xs text-muted-foreground">
            zmiana: {variant.changed.by.name}, {whenOf(variant.changed.at, now)}
          </span>
        </TableCell>
        <TableCell className="whitespace-normal">
          {selectionLabel(variant)}
        </TableCell>
        <TableCell>
          <Statistics variant={variant} />
        </TableCell>
        <TableCell>{statistics.edited}</TableCell>
        <TableCell>{statistics.manual}</TableCell>
        <TableCell>
          {isEditing ? null : (
            <Button
              id={editButtonId}
              type="button"
              variant="ghost"
              aria-label={`Edytuj wariant ${variant.id}`}
              onClick={onEdit}
            >
              <Pencil aria-hidden />
              Edytuj
            </Button>
          )}
        </TableCell>
      </TableRow>
      {isEditing ? (
        <TableRow>
          <TableCell colSpan={6} className="whitespace-normal">
            {children}
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
