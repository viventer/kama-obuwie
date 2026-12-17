"use client";

import {
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  History,
  Info,
  LoaderCircle,
  Lock,
  Pencil,
  RefreshCw,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/useToast";
import { restoreAiRulesAction, saveAiRulesAction } from "@/modules/ai/actions";
import type { AiRulesHistoryView, AiRulesPageView } from "@/modules/ai/schemas";
import { AiRulesHistory } from "./AiRulesHistory";
import { RulesDialog } from "./RulesDialog";
import {
  type AiRulesPreview,
  type Draft,
  emptyDraft,
  type FieldRow,
  fieldRows,
  lengthMessage,
  viewSignature,
} from "./rulesDraft";
import { type RulesHistoryMode, rulesHref } from "./rulesHref";
import {
  areaVersionLabel,
  COPIED_MINE,
  copiedToast,
  copyForAgent,
  copyMyChanges,
  FIELD_MAX,
  formatCount,
  fromCodeAlert,
  LEAVE_TITLE,
  leaveDescription,
  NO_RESPONSE,
  NOTE_MAX,
  restoredToast,
  savedToast,
  saveStatus,
  taskCountLabel,
  UNEXPECTED,
  versionMeta,
} from "./rulesText";

const TEXTAREA =
  "field-sizing-fixed min-h-28 resize-y font-mono text-[0.8125rem] leading-5 aria-invalid:border-input aria-invalid:shadow-xs aria-invalid:ring-0 focus-visible:aria-invalid:border-ring focus-visible:aria-invalid:ring-[3px] focus-visible:aria-invalid:ring-ring/50 dark:aria-invalid:border-input dark:aria-invalid:ring-0";

function freshDraft(view: AiRulesPageView): Draft {
  return {
    values: emptyDraft(view),
    note: "",
    saving: false,
    conflict: null,
    lengthAlert: null,
  };
}

function previewDraft(view: AiRulesPageView, preview?: AiRulesPreview): Draft {
  const error = preview?.error;
  return {
    values: emptyDraft(view, preview?.values),
    note: preview?.note ?? "",
    saving: preview?.saving ?? false,
    conflict: error?.code === "CONFLICT" ? error.message : null,
    lengthAlert: error?.code === "INVALID" ? error.message : null,
  };
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function AreaNav({
  view,
  dirty,
  disabled,
  onPick,
}: {
  view: AiRulesPageView;
  dirty: boolean;
  disabled: boolean;
  onPick: (area: string) => void;
}) {
  return (
    <nav aria-label="Obszary AI" className="sticky top-4 flex flex-col gap-1">
      {view.areas.map((link) => {
        const current = link.area === view.area;
        return (
          <button
            key={link.area}
            type="button"
            aria-current={current ? "page" : undefined}
            disabled={disabled}
            onClick={() => onPick(link.area)}
            className={`flex w-full flex-col items-start gap-0.5 rounded-xs px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 ${
              current ? "bg-muted font-medium" : "hover:bg-foreground/8"
            }`}
          >
            <span>
              {link.name}
              {current && dirty ? (
                <span className="text-brand" title="niezapisane zmiany">
                  {" "}
                  ●
                </span>
              ) : null}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {areaVersionLabel(link.version)}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

function FieldCard({
  row,
  saving,
  onChange,
}: {
  row: FieldRow;
  saving: boolean;
  onChange: (key: string, value: string) => void;
}) {
  const rows = Math.min(18, Math.max(4, row.value.split("\n").length + 1));
  return (
    <div
      className={`flex flex-col gap-2 rounded-xs border bg-card px-5 py-4 ${
        row.over ? "border-destructive" : row.changed ? "border-brand" : ""
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-[0.9375rem]" htmlFor={`f-${row.key}`}>
          {row.label}
        </label>
        {row.changed ? (
          <Badge variant="secondary">
            <Pencil aria-hidden />
            zmienione
          </Badge>
        ) : null}
        {row.fromCode ? (
          <Badge variant="outline">
            <Info aria-hidden />Z kodu, jeszcze nie zapisane w panelu
          </Badge>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">{row.hint}</p>
      <Textarea
        id={`f-${row.key}`}
        rows={rows}
        readOnly={saving}
        value={row.value}
        aria-invalid={row.over || undefined}
        aria-describedby={`c-${row.key}`}
        className={TEXTAREA}
        onChange={(event) => onChange(row.key, event.target.value)}
      />
      <div className="flex justify-between gap-4 text-xs text-muted-foreground">
        <span>Używa: {row.users}</span>
        <span
          id={`c-${row.key}`}
          className={
            row.over
              ? "font-medium text-destructive tabular-nums"
              : "tabular-nums"
          }
        >
          {formatCount(row.value.length)} / {formatCount(FIELD_MAX)}
        </span>
      </div>
    </div>
  );
}

function FixedRules({ fixed }: { fixed: AiRulesPageView["fixed"] }) {
  return (
    <details className="group rounded-xs border">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <Lock aria-hidden className="size-4" />
        <span>
          Reguły stałe (tylko do odczytu) · {taskCountLabel(fixed.length)}
        </span>
        <span className="font-normal text-muted-foreground">
          Zmiana przez agenta i wdrożenie
        </span>
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-4 px-4 pb-4">
        {fixed.map((task) => (
          <div key={task.name}>
            <h3 className="mb-1.5 text-[0.8125rem] font-medium">{task.name}</h3>
            <div className="max-h-88 overflow-auto rounded-xs bg-muted p-3 font-mono text-xs leading-tight whitespace-pre-wrap text-muted-foreground">
              {task.text.split(/(‹zasady: [^›]+›)/g).map((part, index) =>
                part.startsWith("‹zasady:") ? (
                  <span
                    key={`${index}-${part}`}
                    className="font-medium text-brand"
                  >
                    {part}
                  </span>
                ) : (
                  part
                ),
              )}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}

export function AiRulesEditor({
  view,
  history,
  historyError,
  historyMode,
  preview,
}: {
  view: AiRulesPageView;
  history: AiRulesHistoryView | null;
  historyError: string | null;
  /** From the page address: the sheet follows it, including the browser's back button. */
  historyMode: RulesHistoryMode;
  preview?: AiRulesPreview;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, startTransition] = useTransition();
  const fixture = preview != null;
  const signature = viewSignature(view);
  const [seen, setSeen] = useState(signature);
  const [draft, setDraft] = useState(() => previewDraft(view, preview));
  const [open, setOpen] = useState(
    () => historyMode !== "closed" || history != null || historyError != null,
  );
  const [modeSeen, setModeSeen] = useState(historyMode);
  const [compareVersion, setCompareVersion] = useState<number | null>(
    () => history?.compare?.version ?? null,
  );
  const [restoreVersion, setRestoreVersion] = useState<number | null>(
    preview?.restoreVersion ?? null,
  );
  const [leaveTo, setLeaveTo] = useState<string | null>(null);

  if (seen !== signature) {
    const previousArea = seen.split("\u0000")[0];
    setSeen(signature);
    setLeaveTo(null);
    setRestoreVersion(null);
    setDraft((current) => {
      // Keep a conflict, and the text under it, when a refetch brings the newer
      // version. "Otwórz ponownie" is what drops both.
      if (current.conflict && previousArea === view.area) {
        return { ...current, saving: false };
      }
      return freshDraft(view);
    });
  }
  if (modeSeen !== historyMode) {
    setModeSeen(historyMode);
    setOpen(historyMode !== "closed");
    setCompareVersion(
      historyMode === "compare" ? (history?.compare?.version ?? null) : null,
    );
  }

  const state = fieldRows(view, draft.values);
  const unsavedRef = useRef(state.unsaved);
  unsavedRef.current = state.unsaved;
  const nameRef = useRef(view.name);
  nameRef.current = view.name;

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!unsavedRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!unsavedRef.current || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target === "_blank" || link.origin !== window.location.origin)
        return;
      event.preventDefault();
      event.stopPropagation();
      const agreed = window.confirm(
        `${LEAVE_TITLE}\n\n${leaveDescription(nameRef.current)}`,
      );
      if (!agreed) return;
      router.push(`${link.pathname}${link.search}${link.hash}`);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [router]);

  const fixtureToast = useRef(preview);
  useEffect(() => {
    const first = fixtureToast.current;
    if (!first) return;
    fixtureToast.current = undefined;
    if (first.toast) showToast(first.toast, "success");
    const error = first.error;
    if (error && error.code !== "CONFLICT" && error.code !== "INVALID") {
      showToast(error.message, "error");
    }
  }, [showToast]);

  const go = (href: string) => {
    startTransition(() => router.push(href));
  };

  const onChange = (key: string, value: string) => {
    setDraft((prev) => {
      const values = { ...prev.values, [key]: value };
      const rows = fieldRows(view, values).rows;
      const stillOver = rows.some((row) => row.over);
      return {
        ...prev,
        values,
        lengthAlert: prev.lengthAlert && stillOver ? lengthMessage(rows) : null,
      };
    });
  };

  const discard = () => {
    setDraft((prev) => ({
      ...prev,
      values: emptyDraft(view),
      note: "",
      lengthAlert: null,
    }));
  };

  const save = async () => {
    if (draft.saving || draft.conflict || !state.dirty) return;
    const tooLong = lengthMessage(state.rows);
    if (tooLong) {
      setDraft((prev) => ({ ...prev, lengthAlert: tooLong }));
      return;
    }
    setDraft((prev) => ({ ...prev, saving: true, lengthAlert: null }));
    const fields: Record<string, string> = {};
    for (const row of state.rows) fields[row.key] = row.value;
    const result = await saveAiRulesAction({
      area: view.area,
      baseVersion: view.version,
      fields,
      note: draft.note.trim(),
    }).catch(() => null);
    if (!result) {
      setDraft((prev) => ({ ...prev, saving: false }));
      showToast(NO_RESPONSE, "error");
      return;
    }
    if (!result.ok) {
      const { code, message } = result.error;
      setDraft((prev) => ({
        ...prev,
        saving: false,
        conflict: code === "CONFLICT" ? message : prev.conflict,
        lengthAlert: code === "INVALID" ? message : prev.lengthAlert,
      }));
      if (code !== "CONFLICT" && code !== "INVALID")
        showToast(message, "error");
      return;
    }
    showToast(savedToast(result.data.version), "success");
    setDraft((prev) => ({ ...prev, saving: false, note: "" }));
    if (!fixture) router.refresh();
  };

  const copyAgent = async () => {
    const text = copyForAgent({
      name: view.name,
      version: view.version,
      author: view.author,
      fields: state.copyFields,
      fixed: view.fixed,
    });
    const wrote = await writeClipboard(text);
    showToast(
      wrote ? copiedToast(view.name) : UNEXPECTED,
      wrote ? "success" : "error",
    );
  };

  const copyMine = async () => {
    const wrote = await writeClipboard(copyMyChanges(state.copyFields));
    showToast(wrote ? COPIED_MINE : UNEXPECTED, wrote ? "success" : "error");
  };

  const confirmRestore = async () => {
    if (restoreVersion == null || draft.saving) return;
    const version = restoreVersion;
    setDraft((prev) => ({ ...prev, saving: true }));
    const result = await restoreAiRulesAction({
      area: view.area,
      baseVersion: view.version,
      version,
    }).catch(() => null);
    if (!result) {
      setDraft((prev) => ({ ...prev, saving: false }));
      showToast(NO_RESPONSE, "error");
      return;
    }
    if (!result.ok) {
      setDraft((prev) => ({
        ...prev,
        saving: false,
        conflict:
          result.error.code === "CONFLICT" ? result.error.message : null,
      }));
      if (result.error.code === "CONFLICT") {
        setRestoreVersion(null);
        setOpen(false);
        if (!fixture) go(rulesHref(view.area));
        return;
      }
      showToast(result.error.message, "error");
      return;
    }
    setRestoreVersion(null);
    setCompareVersion(null);
    showToast(restoredToast(version, result.data.version), "success");
    setDraft((prev) => ({ ...prev, saving: false, note: "" }));
    if (!fixture) {
      router.refresh();
      go(rulesHref(view.area, {}));
    }
  };

  const status = saveStatus({
    saving: draft.saving,
    edited: state.edited,
    fromCode: state.fromCode,
  });
  const canSave = state.dirty && !draft.saving && !draft.conflict;

  return (
    <>
      <form
        className="grid grid-cols-[14rem_minmax(0,1fr)] items-start gap-8"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <AreaNav
          view={view}
          dirty={state.unsaved}
          disabled={draft.saving}
          onPick={(area) => {
            if (area === view.area || draft.saving) return;
            if (state.unsaved) {
              setLeaveTo(area);
              return;
            }
            setOpen(false);
            router.push(rulesHref(area));
          }}
        />
        <section
          className="flex min-w-0 flex-col gap-5"
          aria-labelledby="area-title"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="area-title" className="text-xl font-medium">
                {view.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                {versionMeta(view.version, view.author)}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void copyAgent()}
              >
                <Copy aria-hidden />
                Kopiuj dla agenta
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setOpen(true);
                  setCompareVersion(null);
                  if (!fixture) go(rulesHref(view.area, {}));
                }}
              >
                <History aria-hidden />
                Historia
              </Button>
            </div>
          </div>
          {draft.conflict ? (
            <Alert variant="destructive" role="alert" className="items-start">
              <CircleAlert aria-hidden />
              <div>
                <p>{draft.conflict}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void copyMine()}
                  >
                    <Copy aria-hidden />
                    Kopiuj moje zmiany
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setDraft((prev) => ({
                        ...prev,
                        values: emptyDraft(view),
                        note: "",
                        conflict: null,
                        lengthAlert: null,
                      }));
                      router.refresh();
                    }}
                  >
                    <RefreshCw aria-hidden />
                    Otwórz ponownie
                  </Button>
                </div>
              </div>
            </Alert>
          ) : null}
          {draft.lengthAlert ? (
            <Alert variant="destructive" role="alert" className="items-start">
              <CircleAlert aria-hidden />
              <p>{draft.lengthAlert}</p>
            </Alert>
          ) : null}
          {state.fromCode.length > 0 ? (
            <Alert className="items-start">
              <Info aria-hidden />
              <p>{fromCodeAlert(state.fromCode)}</p>
            </Alert>
          ) : null}
          {state.rows.map((row) => (
            <FieldCard
              key={row.key}
              row={row}
              saving={draft.saving}
              onChange={onChange}
            />
          ))}
          <FixedRules fixed={view.fixed} />
        </section>
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 col-span-2 flex justify-center">
          <div className="pointer-events-auto flex w-[90%] max-w-[1440px] flex-wrap items-center gap-3 rounded-xs border bg-card p-3 shadow-[0_6px_24px_rgb(0_0_0/0.25)]">
            <span
              className={`flex min-w-56 items-center gap-1.5 text-sm ${
                state.dirty || draft.saving ? "" : "text-muted-foreground"
              }`}
              aria-live="polite"
            >
              {state.dirty && !draft.saving ? (
                <Pencil aria-hidden className="size-3.5" />
              ) : null}
              {status}
            </span>
            <Input
              className="max-w-xl flex-1"
              maxLength={NOTE_MAX}
              placeholder="Co zmieniono? (opcjonalnie)"
              aria-label="Co zmieniono? (opcjonalnie)"
              value={draft.note}
              disabled={!state.dirty || draft.conflict !== null || draft.saving}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, note: event.target.value }))
              }
            />
            <Button
              type="button"
              variant="outline"
              disabled={!state.dirty || draft.saving}
              onClick={discard}
            >
              Odrzuć zmiany
            </Button>
            <Button type="submit" variant="important" disabled={!canSave}>
              {draft.saving ? (
                <LoaderCircle
                  aria-hidden
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Check aria-hidden />
              )}
              Zapisz
            </Button>
          </div>
        </div>
      </form>
      <AiRulesHistory
        open={open}
        areaName={view.name}
        history={history}
        error={historyError}
        pending={pending}
        compareVersion={compareVersion}
        restoreVersion={restoreVersion}
        unsaved={state.unsaved}
        restoring={draft.saving}
        onClose={() => {
          setOpen(false);
          setCompareVersion(null);
          if (!fixture) go(rulesHref(view.area));
        }}
        onCompare={(version) => {
          setCompareVersion(version);
          if (!fixture) go(rulesHref(view.area, { version }));
        }}
        onBack={() => {
          setCompareVersion(null);
          if (!fixture) go(rulesHref(view.area, {}));
        }}
        onAskRestore={setRestoreVersion}
        onCancelRestore={() => setRestoreVersion(null)}
        onConfirmRestore={() => void confirmRestore()}
      />
      <RulesDialog
        open={leaveTo != null}
        title={LEAVE_TITLE}
        description={leaveDescription(view.name)}
        cancelLabel="Zostań"
        confirmLabel="Porzuć zmiany"
        confirmVariant="destructive"
        onCancel={() => setLeaveTo(null)}
        onConfirm={() => {
          const area = leaveTo;
          setLeaveTo(null);
          if (area) router.push(rulesHref(area));
        }}
      />
    </>
  );
}
