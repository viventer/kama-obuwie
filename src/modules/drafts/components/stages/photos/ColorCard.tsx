"use client";

import { useDroppable } from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { Upload as UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PHOTO_TYPES } from "@/modules/drafts/action-schemas";
import type { AiPhoto } from "@/modules/drafts/schemas";
import { TILE } from "./PhotoTile";

const KINDS: Array<[AiPhoto["kind"], string]> = [
  ["thumb", "Miniaturka"],
  ["use", "W użyciu"],
];

const photosWord = (count: number) => {
  if (count === 1) return "1 zdjęcie";
  const isFew =
    [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100);
  return `${count} ${isFew ? "zdjęcia" : "zdjęć"}`;
};

const hasFiles = (event: React.DragEvent) =>
  event.dataTransfer.types.includes("Files");

/** The photos of one color, with "Dodaj zdjęcia" and the place for AI photos after the last one. */
export default function ColorCard({
  colorId,
  name,
  photoIds,
  isNew,
  locked,
  onAdd,
  onAddReady,
  aiSlot,
  isFileDragging,
  children,
}: {
  colorId: string;
  name: string;
  photoIds: string[];
  isNew: boolean;
  locked: boolean;
  onAdd: (files: File[]) => void;
  /** "Wgraj gotowe". */
  onAddReady: (file: File, kind: AiPhoto["kind"]) => void;
  /** The place of F5: items of the list of photos. */
  aiSlot: React.ReactNode;
  /** Files from the computer are over the page: the card shows that it takes them. */
  isFileDragging: boolean;
  /** The tiles. */
  children: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const readyInput = useRef<HTMLInputElement>(null);
  const readyKind = useRef<AiPhoto["kind"]>("thumb");
  // Leaving a child fires too, so count how deep the files are.
  const fileDepth = useRef(0);
  const [isFileOver, setIsFileOver] = useState(false);
  const takesFiles = isFileDragging && !locked;
  const { setNodeRef, isOver } = useDroppable({
    id: `color:${colorId}`,
    disabled: locked,
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={name}
      data-field={`photos:${colorId}`}
      tabIndex={-1}
      className={cn(
        "relative flex flex-col gap-3 rounded-xs border bg-card p-4",
        isOver && "border-ring",
        // The 2 px dashed frame is an outline over the 1 px border, so the card keeps its size and nothing moves.
        takesFiles &&
          "border-transparent outline-2 -outline-offset-2 outline-border outline-dashed",
        takesFiles && isFileOver && "bg-foreground/5 outline-ring",
      )}
      onDragEnter={(event) => {
        if (locked || !hasFiles(event)) return;
        fileDepth.current += 1;
        setIsFileOver(true);
      }}
      onDragLeave={(event) => {
        if (locked || !hasFiles(event)) return;
        fileDepth.current = Math.max(0, fileDepth.current - 1);
        if (fileDepth.current === 0) setIsFileOver(false);
      }}
      onDragOver={(event) => {
        if (!locked && hasFiles(event)) event.preventDefault();
      }}
      onDrop={(event) => {
        fileDepth.current = 0;
        setIsFileOver(false);
        if (locked || !hasFiles(event)) return;
        event.preventDefault();
        onAdd([...event.dataTransfer.files]);
      }}
    >
      {takesFiles && (
        <p
          className={cn(
            "pointer-events-none absolute inset-x-0 top-1/2 z-30 mx-auto flex w-fit -translate-y-1/2 items-center gap-2 rounded-xs border bg-background px-3 py-2 text-sm shadow-sm",
            !isFileOver && "text-muted-foreground",
          )}
        >
          <UploadIcon aria-hidden className="size-4" />
          {isFileOver
            ? `Upuść, żeby dodać do koloru ${name}`
            : `Upuść tutaj, żeby dodać do koloru ${name}`}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-medium">{name}</h2>
        {isNew && <Badge>Nowy</Badge>}
        <span className="text-sm text-muted-foreground">
          {photosWord(photoIds.length)}
        </span>
        <span className="grow" />
        <Button
          disabled={locked}
          aria-label={`Dodaj zdjęcia: ${name}`}
          onClick={() => input.current?.click()}
        >
          <UploadIcon aria-hidden /> Dodaj zdjęcia
        </Button>
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept={PHOTO_TYPES.join()}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            if (files.length > 0) onAdd(files);
          }}
        />
      </div>
      <SortableContext items={photoIds} strategy={rectSortingStrategy}>
        <ul className="flex flex-wrap gap-2">
          {children}
          {aiSlot}
          {!locked && (
            <li
              className={`${TILE} flex flex-col items-center justify-center gap-1 border-2 border-dashed bg-transparent p-1`}
            >
              <span className="text-xs text-muted-foreground">
                Wgraj gotowe
              </span>
              {KINDS.map(([kind, label]) => (
                <Button
                  key={kind}
                  variant="outline"
                  className="h-7 w-full px-1 text-xs"
                  aria-label={`Wgraj gotowe: ${label}, ${name}`}
                  onClick={() => {
                    readyKind.current = kind;
                    readyInput.current?.click();
                  }}
                >
                  {label}
                </Button>
              ))}
              <input
                ref={readyInput}
                type="file"
                hidden
                accept={PHOTO_TYPES.join()}
                onChange={(event) => {
                  const [file] = event.target.files ?? [];
                  event.target.value = "";
                  if (file) onAddReady(file, readyKind.current);
                }}
              />
            </li>
          )}
        </ul>
      </SortableContext>
    </section>
  );
}
