"use client";

import {
  ChevronLeft,
  CircleAlert,
  Images,
  LoaderCircle,
  Lock,
  Plus,
  Trash2,
  TriangleAlert,
  Undo2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Button } from "@/components/admin/ui/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/admin/ui/toggle-group";
import { Alert } from "@/components/ui/alert";
import { PHOTO_TYPES } from "@/modules/drafts/action-schemas";
import SaveState from "@/modules/drafts/components/card/SaveState";
import { useCutoutPageOpen } from "@/modules/drafts/components/cutout/CutoutProvider";
import { cutoutActionId } from "@/modules/drafts/cutoutState";
import { useFileDragging } from "@/modules/drafts/hooks/useFileDragging";
import {
  moveColors,
  movePhotos,
  splitColors,
} from "@/modules/drafts/photoGroups";
import type { ImportData } from "@/modules/drafts/types";
import { ApproveDialog, ZoomDialog } from "./ImportDialogs";
import ImportFooter from "./ImportFooter";
import ImportModel from "./ImportModel";
import type { TileActions } from "./PhotoTile";
import { colorsText, importDate, modelsText, photosText } from "./text";
import { newId, useImport } from "./useImport";

const FILE_HINT = "JPEG, PNG albo WebP, do 30 MB";
const LIST = "/admin-panel/drafts";

const TILE_SIZES = {
  s: { label: "Małe", className: "[--tile:4.25rem]" },
  m: { label: "Średnie", className: "[--tile:5.75rem]" },
  l: { label: "Duże", className: "[--tile:8.75rem]" },
} as const;

type Drag = { kind: "photos"; ids: string[] } | { kind: "color"; id: string };
type Target = { kind: "model" | "group"; id: string } | { kind: "new" };

/** The import of a session: uploading, arranging photos into colors and models, approving. */
export default function ImportScreen({ data }: { data: ImportData }) {
  const state = useImport(data);
  useCutoutPageOpen([cutoutActionId({ importId: data.import.id })]);
  const [tile, setTile] = useState<keyof typeof TILE_SIZES>("m");
  const [selection, setSelection] = useState<string[]>([]);
  const [picks, setPicks] = useState<string[]>([]);
  const [zoomed, setZoomed] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"approve" | "delete" | null>(null);
  const [dragging, setDragging] = useState<Drag["kind"] | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  const anchor = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const groups = state.cards.flatMap((card) => card.groups);
  const order = groups.flatMap(({ photoIds }) => photoIds);
  // What was selected can be gone after an undo, a removal or an approval.
  const selected = selection.filter((id) => order.includes(id));
  const picked = picks.filter((id) => groups.some((group) => group.id === id));
  const selectedSet = new Set(selected);
  const clear = () => {
    setSelection([]);
    setPicks([]);
  };
  const busy = order.filter((id) => state.statusOf(id).kind === "busy").length;
  const sent = order.filter((id) => state.statusOf(id).kind === "ready").length;
  const isEmpty = state.cards.length === 0;
  const date = importDate(data.import.createdAt);

  const startDrag = (next: Drag, event: React.DragEvent) => {
    if (state.isReadOnly) return event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", next.kind);
    drag.current = next;
    // Chrome ends a drag when the page changes under it in the same tick.
    setTimeout(() => setDragging(drag.current?.kind ?? null));
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(null);
    setOver(null);
  };

  const accepts = (what: Drag, target: Target): boolean => {
    if (what.kind === "photos") return target.kind !== "model";
    const source = state.cards.find((card) =>
      card.groups.some(({ id }) => id === what.id),
    );
    if (target.kind === "new") return (source?.groups.length ?? 0) > 1;
    return target.kind === "model" && source?.id !== target.id;
  };
  const drop = (what: Drag, target: Target) => {
    if (what.kind === "color") {
      state.change((cards) =>
        target.kind === "new"
          ? splitColors(cards, [what.id], newId)
          : moveColors(
              cards,
              [what.id],
              target.kind === "model" ? target.id : "",
            ),
      );
      return;
    }
    if (target.kind === "model") return;
    state.change((cards) =>
      movePhotos(
        cards,
        what.ids,
        target.kind === "group"
          ? { kind: "group", groupId: target.id }
          : { kind: "newModel" },
        state.rank,
        newId,
      ),
    );
    clear();
  };
  const dropProps = (target: Target): React.HTMLAttributes<HTMLElement> => {
    const key = target.kind === "new" ? "new" : `${target.kind}:${target.id}`;
    return {
      onDragOver(event) {
        if (!drag.current || !accepts(drag.current, target)) return;
        event.preventDefault();
        event.stopPropagation();
        setOver(key);
      },
      onDragLeave(event) {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOver((current) => (current === key ? null : current));
      },
      onDrop(event) {
        const what = drag.current;
        if (!what || !accepts(what, target)) return;
        event.preventDefault();
        event.stopPropagation();
        drop(what, target);
        endDrag();
      },
    };
  };

  // Tiles are memoized, so their callbacks are one object that reads the newest values.
  const newest = useRef({ state, order, selected });
  newest.current = { state, order, selected };
  const startDragRef = useRef(startDrag);
  startDragRef.current = startDrag;
  const [tileActions] = useState<
    TileActions & { retryable(photoId: string): boolean }
  >(() => ({
    onSelect(id, isRange) {
      const { order, selected } = newest.current;
      setPicks([]);
      const from = anchor.current ? order.indexOf(anchor.current) : -1;
      anchor.current = id;
      if (!isRange || from === -1)
        return setSelection(
          selected.includes(id)
            ? selected.filter((other) => other !== id)
            : [...selected, id],
        );
      const to = order.indexOf(id);
      const range = order.slice(Math.min(from, to), Math.max(from, to) + 1);
      setSelection([...new Set([...selected, ...range])]);
    },
    onZoom: setZoomed,
    onRetry: (id) => newest.current.state.retry(id),
    onRemove: (id) => newest.current.state.remove([id]),
    onDragStart(id, event) {
      const { selected } = newest.current;
      startDragRef.current(
        { kind: "photos", ids: selected.includes(id) ? selected : [id] },
        event,
      );
    },
    retryable: (id) => {
      const status = newest.current.state.statusOf(id);
      return status.kind === "failed" && status.canRetry;
    },
  }));

  // Files can be dropped anywhere on the page, and Ctrl+Z undoes outside of the fields.
  useEffect(() => {
    const isFiles = (event: DragEvent) =>
      !drag.current && event.dataTransfer?.types.includes("Files");
    const dragOver = (event: DragEvent) => {
      if (isFiles(event)) event.preventDefault();
    };
    const dropFiles = (event: DragEvent) => {
      if (!isFiles(event)) return;
      // Else the browser opens the file.
      event.preventDefault();
      void newest.current.state.addFiles([
        ...(event.dataTransfer?.files ?? []),
      ]);
    };
    const keyDown = (event: KeyboardEvent) => {
      const isUndo = (event.ctrlKey || event.metaKey) && event.key === "z";
      const field = event.target as HTMLElement;
      if (!isUndo || field.closest("input, textarea, [role=dialog]")) return;
      event.preventDefault();
      newest.current.state.undo();
    };
    window.addEventListener("dragover", dragOver);
    window.addEventListener("drop", dropFiles);
    window.addEventListener("keydown", keyDown);
    // A tile that moved during its drag does not get its own `dragend`.
    window.addEventListener("dragend", endDrag);
    window.addEventListener("drop", endDrag);
    return () => {
      window.removeEventListener("dragover", dragOver);
      window.removeEventListener("drop", dropFiles);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("dragend", endDrag);
      window.removeEventListener("drop", endDrag);
    };
  }, []);

  const chooseFiles = () => fileInput.current?.click();
  const isFileDragging = useFileDragging();

  return (
    <div className="flex flex-col gap-3">
      {isFileDragging && !state.isReadOnly && (
        <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-xs border-2 border-dashed border-ring bg-foreground/5">
          <p className="flex items-center gap-3 rounded-xs border bg-background px-4 py-3 shadow-sm">
            <Upload aria-hidden /> Upuść zdjęcia, żeby dodać je do importu
          </p>
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={PHOTO_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          void state.addFiles([...(event.target.files ?? [])]);
          // So that the same file can be chosen again.
          event.target.value = "";
        }}
      />
      <div className="sticky top-0 z-20 flex flex-col gap-2 bg-background py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="ghost" asChild>
              <Link href={LIST}>
                <ChevronLeft aria-hidden />
                Wystawianie
              </Link>
            </Button>
            <h2 className="text-xl font-medium whitespace-nowrap">
              Import z {date}
            </h2>
            <span className="text-sm text-muted-foreground">
              {photosText(order.length)} · {colorsText(groups.length)} ·{" "}
              {modelsText(state.cards.length)}
            </span>
            <SaveState
              status={state.status}
              isReadOnly={state.isViewOnly}
              onRetry={state.retrySave}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              value={tile}
              onValueChange={(value) =>
                value && setTile(value as keyof typeof TILE_SIZES)
              }
              aria-label="Wielkość zdjęć"
            >
              {Object.entries(TILE_SIZES).map(([value, { label }]) => (
                <ToggleGroupItem key={value} value={value} variant="outline">
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Usuń import"
              title="Usuń import"
              disabled={state.isReadOnly}
              onClick={() => setDialog("delete")}
            >
              <Trash2 aria-hidden />
            </Button>
            <Button
              disabled={!state.canUndo || state.isReadOnly}
              onClick={state.undo}
            >
              <Undo2 aria-hidden />
              Cofnij
            </Button>
            <Button disabled={state.isReadOnly} onClick={chooseFiles}>
              <Plus aria-hidden />
              Dodaj zdjęcia
            </Button>
          </div>
        </div>
        {busy > 0 && (
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span>
              Wgrano {sent} z {order.length}. Możesz już układać modele.
            </span>
            <progress
              value={sent}
              max={order.length}
              aria-label="Postęp wgrywania"
              className="h-2 flex-1 accent-primary"
            />
          </div>
        )}
      </div>

      {state.status.kind === "conflict" && (
        <Alert variant="destructive" className="flex-wrap">
          <CircleAlert aria-hidden />
          <span role="alert">{state.status.message}</span>
          <Button onClick={() => window.location.reload()}>Odśwież</Button>
        </Alert>
      )}
      {state.lock?.kind === "other" && (
        <Alert className="flex-wrap">
          <Lock aria-hidden />
          <span className="flex-1">
            {state.lock.person.name} edytuje ten import. Będzie można go
            zmieniać, gdy z niego wyjdzie albo po 10 minutach bez zmian.
          </span>
          <Button onClick={() => window.location.reload()}>Odśwież</Button>
        </Alert>
      )}
      {state.approvedCount > 0 && (
        <Alert className="flex-wrap">
          <Images aria-hidden />
          <span className="flex-1">
            Zatwierdzono {modelsText(state.approvedCount)}. Tu zostały modele
            bez kompletu danych.
          </span>
          <Button asChild>
            <Link href={LIST}>Zobacz listę</Link>
          </Button>
        </Alert>
      )}
      {state.preparing > 0 && (
        <Alert>
          <LoaderCircle aria-hidden className="animate-spin" />
          <span role="status">
            Dzielę {photosText(state.preparing)} na kolory…
          </span>
        </Alert>
      )}
      {state.skipped.length > 0 && (
        <Alert className="flex-wrap">
          <TriangleAlert aria-hidden />
          <span role="status" className="flex-1">
            {state.skipped.length > 1 ? "Pominięto pliki" : "Pominięto plik"}:{" "}
            {state.skipped.join(", ")}. Przyjmujemy {FILE_HINT}.
            {state.skipped.some((name) => /\.hei[cf]$/i.test(name)) &&
              " Zdjęcia HEIC z iPhone’a zapisz najpierw jako JPEG."}
          </span>
          <Button onClick={state.hideSkipped}>Ukryj</Button>
        </Alert>
      )}

      {isEmpty ? (
        <div className="flex flex-col items-center gap-3 rounded-xs border-2 border-dashed px-4 py-16 text-center">
          <Upload aria-hidden className="size-8 text-muted-foreground" />
          <p>
            Przeciągnij tu zdjęcia z całej sesji. Podzielimy je na kolory po
            czasie wykonania i wyglądzie.
          </p>
          <p className="text-xs text-muted-foreground">{FILE_HINT}</p>
          <Button
            variant="important"
            disabled={state.isReadOnly}
            onClick={chooseFiles}
          >
            Wybierz pliki
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Duży prostokąt to model, mały to jeden kolor. Przeciągnij kolor na
            inny kolor, żeby połączyć je w jeden model. Kliknij zdjęcia, żeby je
            zaznaczyć i przenieść.
          </p>
          <div
            className={`grid grid-cols-1 items-start gap-3 lg:grid-cols-2 ${TILE_SIZES[tile].className}`}
          >
            {state.cards.map((card, index) => (
              <ImportModel
                key={card.id}
                position={index + 1}
                state={state}
                card={card}
                colors={data.colors}
                selected={selectedSet}
                picked={new Set(picked)}
                onPick={(id) => {
                  setSelection([]);
                  setPicks(
                    picked.includes(id)
                      ? picked.filter((other) => other !== id)
                      : [...picked, id],
                  );
                }}
                over={over}
                tileActions={tileActions}
                onColorDragStart={(id, event) =>
                  startDrag({ kind: "color", id }, event)
                }
                dropProps={dropProps}
              />
            ))}
          </div>
          <ImportFooter
            state={state}
            selected={selected}
            picked={picked}
            onClear={clear}
            dragging={dragging}
            isOver={over === "new"}
            dropProps={dropProps({ kind: "new" })}
            onApprove={() => setDialog("approve")}
          />
        </>
      )}

      {dialog === "approve" && (
        <ApproveDialog state={state} onClose={() => setDialog(null)} />
      )}
      <ConfirmDialog
        open={dialog === "delete"}
        variant="error"
        message={`Usunąć import z ${date}?`}
        description={`Znikną wszystkie grupy i ${photosText(order.length)}, także surowe pliki. Modele już zatwierdzone z tego importu zostają. Tego nie da się cofnąć.`}
        confirmText="Usuń"
        cancelText="Anuluj"
        onConfirm={() => {
          setDialog(null);
          void state.deleteImport();
        }}
        onCancel={() => setDialog(null)}
      />
      {zoomed && order.includes(zoomed) && (
        <ZoomDialog
          state={state}
          photoId={zoomed}
          order={order}
          onChange={setZoomed}
        />
      )}
    </div>
  );
}
