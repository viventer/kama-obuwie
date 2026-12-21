"use client";

import { FileText, Image as ImageIcon } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/useToast";
import { ATTACHMENT_MIME_TYPES } from "@/modules/customer-service/schemas";
import type { ThreadAttachment } from "@/modules/customer-service/types";
import { usePageEnvironment } from "./environment";
import { FOCUS_RING } from "./styles";

/**
 * A photo or a PDF of the buyer. The address of Allegro needs our token, so the browser cannot open it: the action reads
 * the file and it opens from here. Only images and PDF open in the tab, because a file of another type from a stranger
 * must not run in the page of the panel; the rest is saved.
 */
export default function AttachmentLink({
  threadId,
  attachment,
}: {
  threadId: string;
  attachment: ThreadAttachment;
}) {
  const { actions } = usePageEnvironment();
  const { showToast } = useToast();
  const [isOpening, setIsOpening] = useState(false);
  const Icon = attachment.kind === "PDF" ? FileText : ImageIcon;
  const label = (
    <>
      <span className="grid size-6 place-items-center rounded-[2px] bg-foreground/15">
        <Icon aria-hidden className="size-3.5" />
      </span>
      {attachment.name}
    </>
  );
  const box = `inline-flex items-center gap-1.5 rounded-xs border bg-background py-0.5 pr-2 pl-1 text-xs ${FOCUS_RING}`;

  if (attachment.id === null)
    return (
      <span
        className={`${box} text-muted-foreground`}
        title="Allegro nie udostępnia już tego pliku."
      >
        {label}
      </span>
    );

  const attachmentId = attachment.id;
  async function open() {
    if (isOpening) return;
    setIsOpening(true);
    // Opened first: a window that is opened after the wait is taken for a pop-up.
    const tab = window.open("about:blank", "_blank");
    const result = await actions
      .readAttachment({ threadId, attachmentId })
      .catch(() => null);
    setIsOpening(false);
    if (!result?.ok) {
      tab?.close();
      showToast(
        result?.error.message ?? "Nie udało się pobrać pliku z Allegro.",
        "error",
      );
      return;
    }
    const { content, mimeType, name } = result.data;
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const isSafe = (ATTACHMENT_MIME_TYPES as readonly string[]).includes(
      mimeType,
    );
    if (isSafe && tab) tab.location.href = url;
    else {
      tab?.close();
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <button
      type="button"
      onClick={open}
      aria-busy={isOpening}
      className={`${box} hover:bg-foreground/10`}
    >
      {label}
      <span className="sr-only"> (nowa karta)</span>
    </button>
  );
}
