"use client";

import { Clock, Images, Trash2, Upload, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/admin/ui/button";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { PHOTO_TYPES } from "@/modules/drafts/action-schemas";
import {
  deleteDraftAction,
  deleteImportAction,
} from "@/modules/drafts/actions";
import { cancelUploads } from "@/modules/drafts/client/uploads";
import { variantName } from "@/modules/drafts/colors";
import { draftName } from "@/modules/drafts/modelKey";
import { CARD_STAGES, type CardStage } from "@/modules/drafts/schemas";
import {
  inheritsModel,
  STAGE_LABELS,
  stageStatus,
} from "@/modules/drafts/stages";
import type { DraftListData, DraftListItem } from "@/modules/drafts/types";
import { closeModels, openModel } from "../card/openModels";
import StageMark from "../card/StageMark";
import {
  type Mark,
  plural,
  publishStatus,
  STAGE_STATUS_LABELS,
} from "../card/summaries";
import { dropSession, sessionPhotos } from "../import/uploadSession";
import { useStartImport } from "../import/useStartImport";
import {
  cancelDraftUploads,
  forgetUploads,
} from "../stages/photos/uploadStore";
import { deleteRefusal, nextStep } from "./listRules";

const BASE = "/admin-panel/drafts";
const FILE_HINT = "JPEG, PNG albo WebP, do 30 MB";

const photosText = (count: number) =>
  plural(count, ["zdjęcie", "zdjęcia", "zdjęć"]);

const importName = (createdAt: string) =>
  `Import z ${new Date(createdAt).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "2-digit",
    timeZone: "Europe/Warsaw",
  })}`;

const hasFiles = (event: DragEvent) =>
  event.dataTransfer?.types.includes("Files") ?? false;

/** The screen "Wystawianie": a new import, the imports in work and the drafts with their stages. */
export default function DraftList({
  data,
  isDemo = false,
}: {
  data: DraftListData;
  /** The page with fixed data: nothing is sent to the server. */
  isDemo?: boolean;
}) {
  const router = useRouter();
  const runAction = useRunAction();
  const { showToast } = useToast();
  const { showDialog } = useConfirmDialog();
  const [picked, setPicked] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const start = useStartImport();
  // Pending until the screen of the new import shows, so a second click makes no second one.
  const [isStarting, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const refuseDemo = () => {
    if (isDemo) showToast("Na stronie testowej to nie działa.", "error");
    return isDemo;
  };

  const startImport = (files: File[] = []) => {
    if (isStarting || refuseDemo()) return;
    startTransition(() => start(files));
  };

  // Files can be dropped anywhere on the page.
  const newestStart = useRef(startImport);
  newestStart.current = startImport;
  useEffect(() => {
    // Leaving a child fires too, so count how deep the pointer is.
    let depth = 0;
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setIsDragging(true);
    };
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth -= 1;
      if (depth <= 0) setIsDragging(false);
    };
    const over = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setIsDragging(false);
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length > 0) newestStart.current(files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, []);

  const confirmDelete = (
    title: string,
    description: string,
    remove: () => Promise<unknown>,
  ) =>
    showDialog({
      message: title,
      description: `${description} Tego nie da się cofnąć.`,
      confirmText: "Usuń",
      cancelText: "Anuluj",
      variant: "error",
      onConfirm: () => {
        if (!refuseDemo()) void remove();
      },
    });

  const deleteDraft = ({ draft }: DraftListItem) => {
    const count = draft.colors.reduce(
      (sum, color) => sum + color.photoIds.length,
      0,
    );
    confirmDelete(
      `Usunąć ${draftName(draft)}?`,
      `Zniknie wersja robocza i ${photosText(count)}, także surowe pliki.`,
      async () => {
        cancelDraftUploads(draft.id);
        if (!(await runAction(deleteDraftAction({ draftId: draft.id }))))
          return;
        forgetUploads(draft.id);
        closeModels(draft.id);
      },
    );
  };

  // Its files that are still on their way have no import to go to.
  const deleteImport = async (importId: string) => {
    cancelUploads([...sessionPhotos(importId).keys()]);
    if (await runAction(deleteImportAction({ importId })))
      dropSession(importId);
  };

  const isEmpty = data.drafts.length === 0 && data.imports.length === 0;
  const openable = data.drafts
    .filter(({ lock }) => lock?.kind !== "other")
    .map(({ draft }) => draft.id);
  const chosen = picked.filter((id) => openable.includes(id));

  return (
    <div className="flex flex-col gap-4">
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-xs border-2 border-dashed p-4 ${isDragging ? "border-ring bg-foreground/5" : ""} ${isEmpty ? "min-h-64 justify-center" : ""}`}
      >
        {isDragging ? (
          <p className="flex items-center gap-3">
            <Upload aria-hidden /> Upuść zdjęcia, żeby zacząć nowy import
          </p>
        ) : (
          <div className="flex items-center gap-3">
            <Images aria-hidden className="size-8 shrink-0" />
            <p>
              {isEmpty
                ? "Przeciągnij tu zdjęcia z całej sesji. Podzielimy je na kolory po czasie wykonania i wyglądzie."
                : "Przeciągnij zdjęcia z sesji w dowolne miejsce strony"}
              <span className="block text-xs text-muted-foreground">
                {FILE_HINT}
              </span>
            </p>
          </div>
        )}
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={isStarting}
            onClick={() => startImport()}
          >
            Nowy import
          </Button>
          <Button
            variant="important"
            disabled={isStarting}
            onClick={() => input.current?.click()}
          >
            <Upload aria-hidden /> Wybierz pliki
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
              if (files.length > 0) startImport(files);
            }}
          />
        </div>
      </div>

      {data.imports.map(({ import: batch, author, lock, photoCount }) => {
        const name = importName(batch.createdAt);
        return (
          <Alert key={batch.id}>
            <Clock aria-hidden />
            <p className="min-w-0 flex-1">
              <b>{name}</b> · {photosText(photoCount)} ·{" "}
              {plural(batch.cards.length, ["model", "modele", "modeli"])} ·{" "}
              {author.name}
              {lock?.kind === "other" && ` · edytuje ${lock.person.name}`}
            </p>
            <Button asChild>
              <Link href={`${BASE}/import/${batch.id}`}>Wróć do importu</Link>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-8"
              disabled={lock?.kind === "other"}
              aria-label={`Usuń: ${name}`}
              title={`Usuń: ${name}`}
              onClick={() =>
                confirmDelete(
                  `Usunąć ${name.replace("Import", "import")}?`,
                  `Znikną wszystkie grupy i ${photosText(photoCount)}, także surowe pliki. Modele już zatwierdzone z tego importu zostają.`,
                  () => deleteImport(batch.id),
                )
              }
            >
              <Trash2 aria-hidden />
            </Button>
          </Alert>
        );
      })}

      {data.drafts.length > 0 && (
        <section
          aria-label="Wersje robocze"
          className="flex flex-col gap-2 rounded-xs border bg-card p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-medium">
              Wersje robocze ({data.drafts.length})
            </h2>
            <Button
              disabled={chosen.length === 0}
              onClick={() => {
                for (const id of chosen) openModel(id);
                router.push(`${BASE}/${chosen[0]}`);
              }}
            >
              Otwórz zaznaczone{chosen.length > 0 && ` (${chosen.length})`}
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <Checkbox
                    aria-label="Zaznacz wszystkie"
                    checked={
                      chosen.length > 0 && chosen.length === openable.length
                    }
                    onCheckedChange={(checked) =>
                      setPicked(checked === true ? openable : [])
                    }
                  />
                </TableHead>
                <TableHead>Model</TableHead>
                {CARD_STAGES.map((stage) => (
                  <TableHead key={stage} className="px-1 text-center text-xs">
                    {STAGE_LABELS[stage]}
                  </TableHead>
                ))}
                <TableHead>Co dalej</TableHead>
                <TableHead>Edytuje</TableHead>
                <TableHead>
                  <span className="sr-only">Usuwanie</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.drafts.map((item) => (
                <DraftRow
                  key={item.draft.id}
                  item={item}
                  refusal={deleteRefusal(item, data.drafts)}
                  isPicked={chosen.includes(item.draft.id)}
                  onPick={(isPicked) =>
                    setPicked((before) =>
                      isPicked
                        ? [...before, item.draft.id]
                        : before.filter((id) => id !== item.draft.id),
                    )
                  }
                  onDelete={() => deleteDraft(item)}
                />
              ))}
            </TableBody>
          </Table>
        </section>
      )}
    </div>
  );
}

function markOf(
  { draft, publication }: DraftListItem,
  stage: CardStage,
): { mark: Mark; text: string } {
  if (stage === "publish") return publishStatus(draft, publication);
  const status = stageStatus(draft, stage);
  return { mark: status, text: STAGE_STATUS_LABELS[status] };
}

function DraftRow({
  item,
  refusal,
  isPicked,
  onPick,
  onDelete,
}: {
  item: DraftListItem;
  refusal: string | null;
  isPicked: boolean;
  onPick: (isPicked: boolean) => void;
  onDelete: () => void;
}) {
  const { draft, thumbUrls, lock } = item;
  const name = draftName(draft);
  const href = `${BASE}/${draft.id}`;
  const next = nextStep(item);

  return (
    <TableRow>
      <TableCell>
        <Checkbox
          aria-label={`Zaznacz ${name}`}
          checked={isPicked}
          disabled={lock?.kind === "other"}
          onCheckedChange={(checked) => onPick(checked === true)}
        />
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {draft.colors.map((color, index) =>
              thumbUrls[index] ? (
                // biome-ignore lint/performance/noImgElement: a signed address that changes every hour
                <img
                  key={color.id}
                  src={thumbUrls[index]}
                  alt=""
                  className="size-10 rounded-xs object-cover"
                />
              ) : (
                <span
                  key={color.id}
                  aria-hidden
                  className="size-10 rounded-xs bg-foreground/10"
                />
              ),
            )}
          </div>
          <div>
            <Link href={href} className="font-medium hover:underline">
              {name}
            </Link>
            <span className="block text-xs text-muted-foreground">
              {inheritsModel(draft) && "nowy kolor: "}
              {draft.colors.map(variantName).join(", ")}
            </span>
          </div>
        </div>
      </TableCell>
      {CARD_STAGES.map((stage) => {
        const { mark, text } = markOf(item, stage);
        const label = `${STAGE_LABELS[stage]}: ${text}`;
        return (
          <TableCell key={stage} className="px-1 text-center">
            <Link
              href={`${href}?stage=${stage}`}
              aria-label={`${name}, ${label}`}
              title={label}
              className="inline-flex size-8 items-center justify-center rounded-xs hover:bg-foreground/15"
            >
              <StageMark mark={mark} />
            </Link>
          </TableCell>
        );
      })}
      <TableCell className="whitespace-normal">
        <Link
          href={`${href}?stage=${next.stage}`}
          className={`hover:underline ${next.isFailure ? "text-destructive" : ""}`}
        >
          {next.detail && (
            <span className="block text-xs text-muted-foreground">
              {next.detail}
            </span>
          )}
          {next.text}
        </Link>
      </TableCell>
      <TableCell>
        {lock?.kind === "other" && (
          <span className="flex items-center gap-1 text-muted-foreground">
            <User aria-hidden className="size-4" />
            {lock.person.name}
          </span>
        )}
      </TableCell>
      <TableCell>
        {/* A disabled button shows no title, so the reason is on the box around it. */}
        <span title={refusal ?? `Usuń ${name}`}>
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-8"
            disabled={refusal !== null}
            aria-label={refusal ? `Usuń ${name}: ${refusal}` : `Usuń ${name}`}
            onClick={onDelete}
          >
            <Trash2 aria-hidden />
          </Button>
        </span>
      </TableCell>
    </TableRow>
  );
}
