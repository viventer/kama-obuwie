import type { AiRulesPageView } from "@/modules/ai/schemas";
import { type CopyField, FIELD_MAX, tooLongMessage } from "./rulesText";

/**
 * A fixture painted on top of the view (the dev page only).
 * Production does not pass it, and this file does not import the fixtures.
 */
export type AiRulesPreview = {
  values?: Record<string, string>;
  note?: string;
  saving?: boolean;
  error?: { code: string; message: string };
  toast?: string;
  restoreVersion?: number;
};

export type Draft = {
  values: Record<string, string>;
  note: string;
  saving: boolean;
  conflict: string | null;
  /** The red length alert from the local check before "Zapisz", or a fixture painted as one. */
  lengthAlert: string | null;
};

export function emptyDraft(
  view: AiRulesPageView,
  overrides?: Record<string, string>,
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of view.fields) {
    values[field.key] = overrides?.[field.key] ?? field.value;
  }
  return values;
}

export function viewSignature(view: AiRulesPageView): string {
  return [
    view.area,
    String(view.version),
    ...view.fields.map((field) => field.value),
  ].join("\u0000");
}

export type FieldRow = {
  key: string;
  label: string;
  hint: string;
  users: string;
  value: string;
  fromCode: boolean;
  changed: boolean;
  over: boolean;
};

/** What the form shows on top of the saved view. */
export function fieldRows(
  view: AiRulesPageView,
  values: Record<string, string>,
): {
  rows: FieldRow[];
  edited: string[];
  fromCode: string[];
  /** A person changed a field. A field that only arrived from code does not count. */
  unsaved: boolean;
  dirty: boolean;
  copyFields: CopyField[];
} {
  const edited: string[] = [];
  const fromCode: string[] = [];
  let unsaved = false;
  const rows: FieldRow[] = view.fields.map((field) => {
    const value = values[field.key] ?? "";
    const changed = value !== field.value;
    if (changed) unsaved = true;
    if (field.fromCode) fromCode.push(field.label);
    else if (changed) edited.push(field.label);
    return {
      key: field.key,
      label: field.label,
      hint: field.hint,
      users: field.users.join(", "),
      value,
      fromCode: field.fromCode,
      changed,
      over: value.length > FIELD_MAX,
    };
  });
  return {
    rows,
    edited,
    fromCode,
    unsaved,
    dirty: edited.length > 0 || fromCode.length > 0,
    copyFields: rows.map((row) => ({
      key: row.key,
      label: row.label,
      value: row.value,
      // Only a field the person edited. One that merely arrived from code is not "NIEZAPISANE ZMIANY".
      dirty: row.changed,
    })),
  };
}

export function lengthMessage(rows: FieldRow[]): string {
  return rows
    .filter((row) => row.over)
    .map((row) => tooLongMessage(row.label, row.value.length))
    .join(" ");
}
