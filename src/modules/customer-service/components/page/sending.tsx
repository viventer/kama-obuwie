"use client";

import {
  CircleAlert,
  FileText,
  Paperclip,
  RefreshCw,
  Send,
  TriangleAlert,
  Undo2,
  X,
} from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/admin/ui/button";
import { ATTACHMENT_MIME_TYPES } from "@/modules/customer-service/schemas";
import type {
  AcceptClaimResult,
  SendMessageResult,
  ThreadMessage,
} from "@/modules/customer-service/types";
import type { ActionResult } from "@/server/action";
import { fileSize, when } from "./format";
import { Notice } from "./Notice";
import { BAD } from "./styles";

/**
 * What a failed sending means for the person. UNKNOWN_OUTCOME, no answer at all or an internal error: the message may
 * have arrived, so nothing is offered a second time and the person checks in Allegro (spec §10). `checkHref` is where.
 */
export type SendFailure = {
  message: string;
  isUnknown: boolean;
  checkHref?: string;
};

export function failureOf(
  result: ActionResult<SendMessageResult | AcceptClaimResult> | null,
): SendFailure {
  if (!result)
    return {
      message: "Nie mamy odpowiedzi z serwera.",
      isUnknown: true,
    };
  if (result.ok)
    return {
      message: "Allegro nie potwierdziło wysłania.",
      isUnknown: true,
      checkHref:
        result.data.status === "UNKNOWN_OUTCOME"
          ? result.data.checkHref
          : undefined,
    };
  return {
    message: result.error.message,
    isUnknown: result.error.code === "INTERNAL",
  };
}

const withPeriod = (text: string): string =>
  /[.!?…]$/.test(text) ? text : `${text}.`;

export function AttachedFiles({
  files,
  onRemove,
}: {
  files: File[];
  onRemove: (index: number) => void;
}) {
  if (files.length === 0) return null;
  return (
    <ul className="flex list-none flex-wrap gap-1.5">
      {files.map((file, index) => (
        <li
          key={`${file.name}-${file.size}-${file.lastModified}`}
          className="inline-flex items-center gap-1.5 rounded-xs border bg-background py-0.5 pr-1 pl-1 text-xs"
        >
          <span className="grid size-6 place-items-center rounded-[2px] bg-foreground/15">
            <FileText aria-hidden className="size-3.5" />
          </span>
          {file.name}
          <span className="text-muted-foreground">{fileSize(file.size)}</span>
          <button
            type="button"
            aria-label={`Usuń ${file.name}`}
            onClick={() => onRemove(index)}
            className="grid size-6 place-items-center rounded-xs hover:bg-foreground/15"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function AddFileButton({
  label = "Dodaj plik",
  onlyPdf = false,
  multiple = true,
  onAdd,
  focusName,
}: {
  label?: string;
  onlyPdf?: boolean;
  multiple?: boolean;
  onAdd: (files: File[]) => void;
  focusName?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple={multiple}
        hidden
        tabIndex={-1}
        accept={onlyPdf ? "application/pdf" : ATTACHMENT_MIME_TYPES.join(",")}
        onChange={(event) => {
          onAdd([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="ghost"
        data-focus={focusName}
        onClick={() => input.current?.click()}
      >
        <Paperclip aria-hidden />
        {label}
      </Button>
    </>
  );
}

/** "Od otwarcia wątku pojawiła się nowa wiadomość": nothing was sent. */
export function NewMessageNotice({
  messages,
  now,
  isBusy,
  onBack,
  onForce,
}: {
  messages: ThreadMessage[];
  now: string;
  isBusy: boolean;
  onBack: () => void;
  onForce: () => void;
}) {
  return (
    <Notice
      tone="bad"
      role="alert"
      icon={<TriangleAlert aria-hidden className={BAD} />}
    >
      <p className="font-medium">
        Od otwarcia wątku pojawiła się nowa wiadomość:
      </p>
      {messages.map((message) => (
        <p key={message.id} className="whitespace-pre-line">
          „{message.text}”{" "}
          <span className="text-muted-foreground">
            ({when(message.at, now)})
          </span>
        </p>
      ))}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="button" data-focus="back" onClick={onBack}>
          <Undo2 aria-hidden />
          Wróć
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={isBusy}
          onClick={onForce}
        >
          <Send aria-hidden />
          Wyślij mimo to
        </Button>
      </div>
    </Notice>
  );
}

/** A sending that did not work. With an unknown outcome there is no "again": the message may be in Allegro already. */
export function SendFailureNotice({
  failure,
  salesCenter,
  isBusy,
  onRetry,
}: {
  failure: SendFailure;
  salesCenter: string;
  isBusy: boolean;
  onRetry: () => void;
}) {
  return (
    <Notice
      tone="bad"
      role="alert"
      icon={<CircleAlert aria-hidden className={BAD} />}
      actions={
        failure.isUnknown ? (
          <Button asChild data-focus="retry">
            <a
              href={failure.checkHref ?? salesCenter}
              target="_blank"
              rel="noreferrer"
            >
              Sprawdź w Allegro
              <span className="sr-only"> (nowa karta)</span>
            </a>
          </Button>
        ) : (
          <Button
            type="button"
            data-focus="retry"
            disabled={isBusy}
            onClick={onRetry}
          >
            <RefreshCw aria-hidden />
            Spróbuj ponownie
          </Button>
        )
      }
    >
      <p>
        <b>Nie udało się wysłać.</b> {withPeriod(failure.message)} Tekst i
        załączniki zostały.
      </p>
      <p className="text-muted-foreground">
        {failure.isUnknown
          ? "Nie wiemy, czy wiadomość doszła. Sprawdź w Allegro, zanim ją wyślesz jeszcze raz."
          : "Przed ponowieniem sprawdzimy, czy wiadomość jednak nie doszła."}
      </p>
    </Notice>
  );
}
