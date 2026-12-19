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
import {
  isRulesBackGuard,
  RULES_BACK_GUARD,
  shouldBlockRouterTraverse,
  shouldConfirmRulesBack,
} from "./rulesGuard";
import { RULES_PATH, type RulesHistoryMode, rulesHref } from "./rulesHref";
import {
  areaVersionLabel,
  COPIED_MINE,
  conflictNotice,
  copiedToast,
  copyForAgent,
  copyMyChanges,
  FIELD_MAX,
  formatCount,
  fromCodeAlert,
  LEAVE_PAGE,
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
  "scrollbar scrollbar-track-transparent scrollbar-thumb-secondary field-sizing-fixed min-h-28 resize-y text-[0.8125rem] leading-5 md:text-[0.8125rem] aria-invalid:border-input aria-invalid:ring-ring/50 dark:aria-invalid:ring-ring/50";

/**
 * `* { font-family: "Ubuntu" }` in globals.css sits outside every layer, so it
 * beats Tailwind `font-mono`. An inline family wins over that rule.
 */
const MONO_FONT = "var(--font-ubuntu-mono), ui-monospace, monospace";

function freshDraft(view: AiRulesPageView): Draft {
  return {
    values: emptyDraft(view),
    note: "",
    saving: false,
    conflict: null,
    lengthAlert: null,
  };
}

function sameValues(
  left: Record<string, string>,
  right: Record<string, string>,
): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if ((left[key] ?? "") !== (right[key] ?? "")) return false;
  }
  return true;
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
        style={{ fontFamily: MONO_FONT }}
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
            <div className="max-h-88 overflow-auto scrollbar scrollbar-track-transparent scrollbar-thumb-secondary rounded-xs bg-muted p-3 font-mono text-xs leading-tight whitespace-pre-wrap text-muted-foreground">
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
  /** Field values last taken from the server. Typing moves `draft.values` off this. */
  const [baseline, setBaseline] = useState(
    () => previewDraft(view, preview).values,
  );
  /** The next view replaces the draft: "Otwórz ponownie", or a save/restore that worked. */
  const [accepting, setAccepting] = useState(false);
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
    const areaChanged = previousArea !== view.area;
    const edited = !sameValues(draft.values, baseline);
    const matchesIncoming = !fieldRows(view, draft.values).unsaved;
    setSeen(signature);
    setLeaveTo(null);
    setRestoreVersion(null);
    if (accepting) setAccepting(false);
    // Same area and the person has edits the incoming version does not: keep
    // the fields and block Zapisz. Reset when the area changed, the draft was
    // clean, the text already matches, or the person asked to take the server.
    if (accepting || areaChanged || !edited || matchesIncoming) {
      setBaseline(emptyDraft(view));
      setDraft(freshDraft(view));
    } else {
      setDraft({
        ...draft,
        saving: false,
        conflict: conflictNotice(view.version, view.author),
      });
    }
  }
  if (modeSeen !== historyMode) {
    setModeSeen(historyMode);
    setOpen(historyMode !== "closed");
    setCompareVersion(
      historyMode === "compare" ? (history?.compare?.version ?? null) : null,
    );
    // Back closed the sheet. A restore dialog portaled into it goes with it.
    if (historyMode === "closed") setRestoreVersion(null);
  }

  const state = fieldRows(view, draft.values);
  const unsavedRef = useRef(state.unsaved);
  unsavedRef.current = state.unsaved;
  /** Address before the latest pop, so a same-URL pop is the sentinel. */
  const hrefRef = useRef("");
  /** True when the sentinel is the current history entry. */
  const guardRef = useRef(false);
  /** Set while `history.back()` is ours (drop the sentinel, or leave for real). */
  const skipBackRef = useRef(false);
  /** Runs after that back, once: area `replace`, or a confirmed link. */
  const afterBackRef = useRef<(() => void) | null>(null);
  const withoutGuardRef = useRef<(action: () => void) => void>(() => {});
  withoutGuardRef.current = (action) => {
    if (!isRulesBackGuard(window.history.state)) {
      action();
      return;
    }
    afterBackRef.current = action;
    if (!skipBackRef.current) {
      skipBackRef.current = true;
      window.history.back();
    }
  };
  const pageRef = useRef({
    area: view.area,
    name: view.name,
    first: view.areas[0]?.area ?? "",
  });
  pageRef.current = {
    area: view.area,
    name: view.name,
    first: view.areas[0]?.area ?? "",
  };

  useEffect(() => {
    if (fixture) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!unsavedRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [fixture]);

  // Client Back never fires beforeunload. Stack while the draft is dirty and
  // the sheet is closed: […, this page, sentinel (same URL)]. Back pops the
  // sentinel and we ask; staying pushes it again, leaving goes back once more.
  // The sheet pushes its own entry above the sentinel, so its Back is a URL
  // change and is left to the router. No third argument on pushState: Next
  // would treat a URL as a navigation. Capture runs before Next's popstate.
  useEffect(() => {
    if (fixture) return;
    const onPop = (event: PopStateEvent) => {
      const previousHref = hrefRef.current;
      const leftGuard = guardRef.current;
      const sameUrl = window.location.href === previousHref;
      const skipping = skipBackRef.current;
      if (skipping) skipBackRef.current = false;
      const confirm = shouldConfirmRulesBack({
        dirty: unsavedRef.current,
        leftGuard,
        skipping,
      });
      if (shouldBlockRouterTraverse({ sameUrl, confirm, skipping })) {
        event.stopImmediatePropagation();
      }
      const finish = () => {
        hrefRef.current = window.location.href;
        guardRef.current = isRulesBackGuard(window.history.state);
      };
      if (!confirm) {
        const after = afterBackRef.current;
        afterBackRef.current = null;
        after?.();
        finish();
        return;
      }
      const leave = window.confirm(LEAVE_PAGE);
      if (!leave) {
        window.history.pushState({ [RULES_BACK_GUARD]: true }, "");
        finish();
        return;
      }
      guardRef.current = false;
      skipBackRef.current = true;
      window.history.back();
    };
    window.addEventListener("popstate", onPop, true);
    return () => window.removeEventListener("popstate", onPop, true);
  }, [fixture]);

  useEffect(() => {
    if (fixture) return;
    hrefRef.current = window.location.href;
    guardRef.current = isRulesBackGuard(window.history.state);
    const guarded = guardRef.current;
    if (state.unsaved && historyMode === "closed" && !guarded) {
      window.history.pushState({ [RULES_BACK_GUARD]: true }, "");
      guardRef.current = true;
      return;
    }
    // Saved or discarded: drop the sentinel. `back` pops it without adding one.
    if (!state.unsaved && historyMode === "closed" && guarded) {
      if (skipBackRef.current) return;
      skipBackRef.current = true;
      window.history.back();
    }
  }, [fixture, state.unsaved, historyMode]);

  useEffect(() => {
    if (fixture) return;
    const onClick = (event: MouseEvent) => {
      if (!unsavedRef.current || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target === "_blank" || link.origin !== window.location.origin)
        return;
      const url = new URL(link.href);
      const samePage = url.pathname === RULES_PATH;
      const requested = url.searchParams.get("area") ?? pageRef.current.first;
      if (samePage && requested === pageRef.current.area) return;
      event.preventDefault();
      event.stopPropagation();
      const message = samePage
        ? `${LEAVE_TITLE}\n\n${leaveDescription(pageRef.current.name)}`
        : LEAVE_PAGE;
      if (!window.confirm(message)) return;
      const href = `${url.pathname}${url.search}${url.hash}`;
      // Replace/push the real entry. A sentinel on top would be the one replaced.
      withoutGuardRef.current(() => {
        if (samePage) startTransition(() => router.replace(href));
        else router.push(href);
      });
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [fixture, router, startTransition]);

  // A toast fired in this effect is lost: it runs before the root Toaster
  // subscribes. The timeout waits until that effect has run. "zapisano",
  // "błąd zapisu" and "skopiowano" are fixture states that only show a toast.
  const toastedFixture = useRef(false);
  useEffect(() => {
    if (!preview || toastedFixture.current) return;
    const pending = preview;
    const timer = window.setTimeout(() => {
      if (toastedFixture.current) return;
      const error = pending.error;
      const hasError =
        error != null && error.code !== "CONFLICT" && error.code !== "INVALID";
      if (pending.toast == null && !hasError) return;
      toastedFixture.current = true;
      if (pending.toast) showToast(pending.toast, "success");
      if (hasError && error) showToast(error.message, "error");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [preview, showToast]);

  const go = (href: string) => {
    startTransition(() => router.push(href));
  };

  /**
   * Area changes replace the current entry, so Back does not return to the
   * previous area. The sentinel, if it is on top, is removed first — replace
   * would otherwise eat it and leave the old area underneath.
   */
  const openArea = (area: string) => {
    if (fixture) return;
    withoutGuardRef.current(() =>
      startTransition(() => router.replace(rulesHref(area))),
    );
  };

  const onChange = (key: string, value: string) => {
    if (accepting) setAccepting(false);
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
    const values = emptyDraft(view);
    setBaseline(values);
    setDraft((prev) => ({
      ...prev,
      values,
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
      }));
      if (code !== "CONFLICT") showToast(message, "error");
      return;
    }
    showToast(savedToast(result.data.version), "success");
    setAccepting(true);
    setDraft((prev) => ({ ...prev, saving: false, note: "" }));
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
      const { code, message } = result.error;
      setDraft((prev) => ({
        ...prev,
        saving: false,
        conflict: code === "CONFLICT" ? message : prev.conflict,
      }));
      if (code === "CONFLICT") {
        setRestoreVersion(null);
        setOpen(false);
        if (!fixture) go(rulesHref(view.area));
        return;
      }
      showToast(message, "error");
      return;
    }
    setRestoreVersion(null);
    setCompareVersion(null);
    showToast(restoredToast(version, result.data.version), "success");
    setAccepting(true);
    setDraft((prev) => ({ ...prev, saving: false, note: "" }));
    if (!fixture) go(rulesHref(view.area, {}));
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
          dirty={state.dirty}
          disabled={draft.saving}
          onPick={(area) => {
            if (area === view.area || draft.saving) return;
            if (state.unsaved) {
              setLeaveTo(area);
              return;
            }
            setOpen(false);
            openArea(area);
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
                      setAccepting(true);
                      setBaseline(emptyDraft(view));
                      setDraft((prev) => ({
                        ...prev,
                        values: emptyDraft(view),
                        note: "",
                        conflict: null,
                        lengthAlert: null,
                      }));
                      if (!fixture) router.refresh();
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
          <div className="sticky bottom-4 z-30 flex flex-wrap items-center gap-3 rounded-xs border border-primary bg-card p-3 shadow-[0_6px_24px_rgb(0_0_0/0.25)]">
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
              onChange={(event) => {
                if (accepting) setAccepting(false);
                setDraft((prev) => ({ ...prev, note: event.target.value }));
              }}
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
        </section>
      </form>
      <AiRulesHistory
        open={open}
        areaName={view.name}
        history={history}
        error={historyError}
        pending={pending}
        compareVersion={compareVersion}
        restoreVersion={restoreVersion}
        latestVersion={view.version}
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
          if (area) openArea(area);
        }}
      />
    </>
  );
}
