"use client";

import { useState } from "react";
import { ATTACHMENT_MAX_BYTES, ATTACHMENT_MIME_TYPES } from "../schemas";

const MAX_FILES = 10;

type Options = {
  /** Only PDF: the label of a return. */
  onlyPdf?: boolean;
  max?: number;
};

/** The reason a file cannot be attached, as the person reads it, or null. Checked before anything is sent. */
export function attachmentProblem(file: File, onlyPdf = false): string | null {
  const allowed: readonly string[] = onlyPdf
    ? ["application/pdf"]
    : ATTACHMENT_MIME_TYPES;
  if (!allowed.includes(file.type))
    return `${file.name}: ${onlyPdf ? "tylko PDF" : "tylko obrazy i PDF"}.`;
  if (file.size > ATTACHMENT_MAX_BYTES) return `${file.name}: ponad 2 MB.`;
  if (file.size === 0) return `${file.name}: plik jest pusty.`;
  return null;
}

/** The files of a message. A file that Allegro would refuse never gets on the list. */
export function useAttachments({ onlyPdf = false, max = MAX_FILES }: Options) {
  const [files, setFiles] = useState<File[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  function add(added: Iterable<File>) {
    const problems: string[] = [];
    const accepted = [...files];
    for (const file of added) {
      const reason = attachmentProblem(file, onlyPdf);
      if (reason) problems.push(reason);
      else if (accepted.length >= max) problems.push(`Najwyżej ${max} plików.`);
      else accepted.push(file);
    }
    setFiles(accepted);
    setProblem(problems.length ? [...new Set(problems)].join(" ") : null);
  }

  return {
    files,
    problem,
    add,
    remove: (index: number) =>
      setFiles((current) => current.filter((_, at) => at !== index)),
    clear: () => {
      setFiles([]);
      setProblem(null);
    },
  };
}
