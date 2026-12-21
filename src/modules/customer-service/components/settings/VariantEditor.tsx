"use client";

import { Check } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/admin/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveVariantAction } from "@/modules/customer-service/actions";
import { VARIANT_RULES } from "@/modules/customer-service/schemas";
import {
  TAB_LABELS,
  TEMPLATE_FIELDS,
  templateFieldsOf,
  variantTextProblem,
} from "@/modules/customer-service/templateFields";
import type { ReplyTemplateView } from "@/modules/customer-service/types";
import { claimChoicesLabel, type EditorVariant, insertField } from "./logic";

const NO_RESPONSE =
  "Brak odpowiedzi serwera. Odśwież stronę i sprawdź, czy zmiana się zapisała.";
const NAME_MISSING = "Wpisz nazwę wariantu.";

/**
 * The editor of one variant (mockup D "edycja wariantu"): the name, the text with the buttons of the fields that work in
 * every tab of the template, and who chooses the variant. The rule that chooses cannot be written here, only switched to
 * "Wybiera człowiek". The server checks the text again (K15), so its refusal is shown in the same place.
 */
export default function VariantEditor({
  template,
  variant,
  initialText,
  showProblemAtStart = false,
  onSaved,
  onCancel,
}: {
  template: Pick<ReplyTemplateView, "id" | "tabs">;
  variant: EditorVariant;
  /** The text typed so far. Without it the saved one. */
  initialText?: string;
  /** Only the preview page: the editor opens as after a refused save. */
  showProblemAtStart?: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(variant.name);
  const [text, setText] = useState(initialText ?? variant.text);
  const [selection, setSelection] = useState(variant.selection);
  const [error, setError] = useState<{
    field: "name" | "text";
    message: string;
  } | null>(
    showProblemAtStart
      ? {
          field: "text",
          message: variantTextProblem(text, template.tabs) ?? "",
        }
      : null,
  );
  const [pending, setPending] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  const fields = templateFieldsOf(template.tabs);
  const id = `${template.id}-${variant.id}`;
  const claimChoices = claimChoicesLabel(variant.claim);
  const tabNames = template.tabs.map((tab) => TAB_LABELS[tab]);

  // The first thing the person edits is the text: focus goes there when the editor opens.
  useLayoutEffect(() => {
    textRef.current?.focus();
  }, []);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    textRef.current?.focus();
    textRef.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const insert = (field: string) => {
    const area = textRef.current;
    const next = insertField(
      text,
      {
        start: area?.selectionStart ?? text.length,
        end: area?.selectionEnd ?? text.length,
      },
      field,
    );
    caret.current = next.caret;
    setText(next.text);
    setError(null);
  };

  const fail = (field: "name" | "text", message: string) => {
    setError({ field, message });
    (field === "name" ? nameRef : textRef).current?.focus();
  };

  const save = async () => {
    if (pending) return;
    if (!name.trim()) return fail("name", NAME_MISSING);
    const problem = variantTextProblem(text, template.tabs);
    if (problem) return fail("text", problem);
    setPending(true);
    const result = await saveVariantAction({
      templateId: template.id,
      variantId: variant.id,
      name,
      text,
      selection,
    }).catch(() => null);
    setPending(false);
    if (!result) return fail("text", NO_RESPONSE);
    if (!result.ok) return fail("text", result.error.message);
    onSaved();
  };

  const textError = error?.field === "text" ? error.message : null;
  const nameError = error?.field === "name" ? error.message : null;

  return (
    <fieldset
      aria-label={`Edycja wariantu ${variant.id}`}
      className="m-0 flex min-w-0 flex-col gap-3 border-0 px-2 pt-3 pb-4"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`name-${id}`}>Nazwa wariantu</Label>
        <Input
          ref={nameRef}
          id={`name-${id}`}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? `name-error-${id}` : undefined}
          className="max-w-none"
        />
        {nameError ? (
          <p
            id={`name-error-${id}`}
            role="alert"
            className="text-sm text-destructive"
          >
            {nameError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`text-${id}`}>Tekst</Label>
        <Textarea
          ref={textRef}
          id={`text-${id}`}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          aria-invalid={textError ? true : undefined}
          aria-describedby={
            textError ? `text-error-${id}` : `text-description-${id}`
          }
          className="min-h-28 bg-background"
        />
        {textError ? (
          <p
            id={`text-error-${id}`}
            role="alert"
            className="text-sm text-destructive"
          >
            {textError}
          </p>
        ) : (
          <p
            id={`text-description-${id}`}
            className="text-sm text-muted-foreground"
          >
            Pola w klamrach wstawia kod z danych. Kliknij pole, żeby wstawić je
            w miejscu kursora.
            {template.tabs.length > 1
              ? ` Szablon działa w zakładkach ${tabNames.join(" i ")}, więc są tu tylko pola wspólne dla nich.`
              : ""}
          </p>
        )}
        <fieldset className="m-0 flex min-w-0 flex-wrap gap-1 border-0 p-0">
          <legend className="sr-only">
            Pola danych wspólne dla zakładek: {tabNames.join(", ")}
          </legend>
          {fields.map((field) => (
            <Button
              key={field}
              type="button"
              variant="outline"
              title={TEMPLATE_FIELDS[field]}
              aria-label={`Wstaw pole ${TEMPLATE_FIELDS[field]}`}
              onClick={() => insert(field)}
              className="h-6.5 px-2 font-mono text-xs"
            >
              {`{${field}}`}
            </Button>
          ))}
        </fieldset>
      </div>

      <div className="flex flex-col gap-1.5">
        {claimChoices ? (
          <>
            <p className="text-sm font-medium">Kto wybiera wariant</p>
            <p className="text-sm">{claimChoices}</p>
            <p className="text-sm text-muted-foreground">
              Wariant wybierają wybory w oknie uznania. Tu zmieniasz tylko jego
              tekst.
            </p>
          </>
        ) : (
          <>
            <Label htmlFor={`selection-${id}`}>Kto wybiera wariant</Label>
            <Select
              value={selection}
              onValueChange={(value) =>
                setSelection(value === "DATA" ? "DATA" : "HUMAN")
              }
            >
              <SelectTrigger id={`selection-${id}`} className="max-w-96">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {variant.rule ? (
                  <SelectItem value="DATA">
                    Z danych: {VARIANT_RULES[variant.rule]}
                  </SelectItem>
                ) : null}
                <SelectItem value="HUMAN">Wybiera człowiek</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">
              Reguły wyboru z danych są w kodzie, z testami. Tu można tylko
              przełączyć na wybór przez człowieka.
            </p>
          </>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Po zapisie statystyka tego wariantu liczy się od nowa.
      </p>
      <div className="flex gap-2">
        <Button type="button" aria-disabled={pending} onClick={save}>
          <Check aria-hidden />
          Zapisz zmiany
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Anuluj
        </Button>
      </div>
    </fieldset>
  );
}
