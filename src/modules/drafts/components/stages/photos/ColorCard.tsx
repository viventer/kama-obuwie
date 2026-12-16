"use client";

import { useDroppable } from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { Upload as UploadIcon } from "lucide-react";
import { useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  postpone,
  onAdd,
  onAddReady,
  aiSlot,
  children,
}: {
  colorId: string;
  name: string;
  photoIds: string[];
  isNew: boolean;
  locked: boolean;
  postpone: React.ReactNode;
  onAdd: (files: File[]) => void;
  /** "Wgraj gotowe". */
  onAddReady: (file: File, kind: AiPhoto["kind"]) => void;
  /** The place of F5. */
  aiSlot: React.ReactNode;
  /** The tiles. */
  children: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const readyInput = useRef<HTMLInputElement>(null);
  const readyKind = useRef<AiPhoto["kind"]>("thumb");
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
      className={`flex flex-col gap-3 rounded-xs border bg-card p-4 ${isOver ? "border-ring" : ""}`}
      onDragOver={(event) => {
        if (!locked && hasFiles(event)) event.preventDefault();
      }}
      onDrop={(event) => {
        if (locked || !hasFiles(event)) return;
        event.preventDefault();
        onAdd([...event.dataTransfer.files]);
      }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-medium">{name}</h2>
        {isNew && <Badge>Nowy</Badge>}
        <span className="text-sm text-muted-foreground">
          {photosWord(photoIds.length)}
        </span>
        <span className="grow" />
        {postpone}
        <Button
          size="sm"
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
                  size="sm"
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
      {aiSlot}
    </section>
  );
}
