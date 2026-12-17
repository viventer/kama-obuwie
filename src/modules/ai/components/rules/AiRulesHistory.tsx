"use client";

import { ChevronLeft, LoaderCircle, Undo2 } from "lucide-react";
import { Button } from "@/components/admin/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { AiRulesHistoryView } from "@/modules/ai/schemas";
import { LineDiff } from "./LineDiff";
import { RulesDialog } from "./RulesDialog";
import {
  compareHint,
  compareIntro,
  formatRulesWhen,
  historyTitle,
  restoreButton,
  restoreDescription,
  restoreTitle,
} from "./rulesText";

function VersionRow({
  version,
  current,
  author,
  note,
  changed,
  onCompare,
  onRestore,
}: {
  version: number;
  current: boolean;
  author: string | null;
  note: string | null;
  changed: string[];
  onCompare: () => void;
  onRestore: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xs border p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{historyTitle(version)}</span>
        {current ? <Badge variant="secondary">obecna</Badge> : null}
        {changed.map((label) => (
          <Badge key={label} variant="outline">
            {label}
          </Badge>
        ))}
      </div>
      {version === 0 ? (
        <p className="text-[0.8125rem] text-muted-foreground">
          Treść początkowa z kodu aplikacji
        </p>
      ) : (
        <>
          {author ? (
            <p className="text-[0.8125rem] text-muted-foreground">{author}</p>
          ) : null}
          <p className={note ? "text-sm" : "text-sm text-muted-foreground"}>
            {note ?? "Bez opisu zmiany"}
          </p>
        </>
      )}
      {current ? null : (
        <div className="mt-1 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onCompare}>
            Porównaj z obecną
          </Button>
          <Button type="button" variant="outline" onClick={onRestore}>
            <Undo2 aria-hidden />
            Przywróć
          </Button>
        </div>
      )}
    </div>
  );
}

function CompareBody({
  history,
  onBack,
  onRestore,
}: {
  history: AiRulesHistoryView;
  onBack: () => void;
  onRestore: (version: number) => void;
}) {
  const compare = history.compare;
  if (!compare) return null;
  return (
    <>
      <Button
        type="button"
        variant="link"
        className="h-auto justify-start self-start px-0"
        onClick={onBack}
      >
        <ChevronLeft aria-hidden />
        Wszystkie wersje
      </Button>
      <p className="text-sm">
        {compareIntro(compare.version, history.current)}{" "}
        <span className="text-muted-foreground">
          {compareHint(compare.version)}
        </span>
      </p>
      {compare.fields.map((field) => (
        <div key={field.key}>
          <h3 className="mt-2 mb-1.5 text-sm font-medium">{field.label}</h3>
          <LineDiff before={field.chosen} after={field.current} />
        </div>
      ))}
      <div>
        <Button
          type="button"
          variant="outline"
          onClick={() => onRestore(compare.version)}
        >
          <Undo2 aria-hidden />
          {restoreButton(compare.version)}
        </Button>
      </div>
    </>
  );
}

export function AiRulesHistory({
  open,
  areaName,
  history,
  error,
  pending,
  compareVersion,
  restoreVersion,
  unsaved,
  restoring,
  onClose,
  onCompare,
  onBack,
  onAskRestore,
  onCancelRestore,
  onConfirmRestore,
}: {
  open: boolean;
  areaName: string;
  history: AiRulesHistoryView | null;
  error: string | null;
  pending: boolean;
  compareVersion: number | null;
  restoreVersion: number | null;
  unsaved: boolean;
  restoring: boolean;
  onClose: () => void;
  onCompare: (version: number) => void;
  onBack: () => void;
  onAskRestore: (version: number) => void;
  onCancelRestore: () => void;
  onConfirmRestore: () => void;
}) {
  const compareReady =
    compareVersion != null && history?.compare?.version === compareVersion;
  const waiting =
    !error && (history == null || (compareVersion != null && !compareReady));
  const between = (history?.versions ?? [])
    .map((row) => row.version)
    .filter((version) => restoreVersion != null && version > restoreVersion);
  const next = (history?.current ?? 0) + 1;

  return (
    <>
      <Sheet open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
        <SheetContent
          side="right"
          className="w-[min(48rem,92vw)] gap-0 sm:max-w-none"
        >
          <SheetHeader className="px-6 pt-6 pr-14">
            <SheetTitle>Historia: {areaName}</SheetTitle>
            <SheetDescription>
              Każdy zapis to nowa wersja. Przywrócenie zapisuje starą treść jako
              nową wersję, nic nie znika.
            </SheetDescription>
          </SheetHeader>
          <div
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-6 pb-6"
            aria-busy={waiting || pending}
          >
            {error ? (
              <Alert variant="destructive" role="alert">
                {error}
              </Alert>
            ) : null}
            {waiting ? (
              <div
                role="status"
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <LoaderCircle
                  aria-hidden
                  className="size-5 animate-spin motion-reduce:animate-none"
                />
                Wczytuję historię.
              </div>
            ) : null}
            {!waiting && compareReady && history ? (
              <CompareBody
                history={history}
                onBack={onBack}
                onRestore={onAskRestore}
              />
            ) : null}
            {!waiting && !compareReady && history
              ? history.versions.map((row) => (
                  <VersionRow
                    key={row.version}
                    version={row.version}
                    current={row.version === history.current}
                    author={
                      row.author
                        ? `${row.author.name}, ${formatRulesWhen(row.author.at)}`
                        : null
                    }
                    note={row.note}
                    changed={row.changed}
                    onCompare={() => onCompare(row.version)}
                    onRestore={() => onAskRestore(row.version)}
                  />
                ))
              : null}
          </div>
        </SheetContent>
      </Sheet>
      <RulesDialog
        open={restoreVersion != null}
        title={restoreVersion == null ? "" : restoreTitle(restoreVersion)}
        description={
          restoreVersion == null
            ? ""
            : restoreDescription({
                version: restoreVersion,
                next,
                areaName,
                between,
                unsaved,
              })
        }
        cancelLabel="Anuluj"
        confirmLabel={
          restoreVersion == null ? "" : restoreButton(restoreVersion)
        }
        confirmVariant="important"
        confirmDisabled={restoring}
        confirmIcon={<Undo2 aria-hidden />}
        onCancel={onCancelRestore}
        onConfirm={onConfirmRestore}
      />
    </>
  );
}
