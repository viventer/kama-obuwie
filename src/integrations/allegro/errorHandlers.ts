export interface AllegroErrorItem {
  code: string;
  message: string;
  userMessage?: string | null;
  details?: string | null;
  path?: string | null;
}

export function formatAllegroError(
  baseMessage: string,
  allegroErrors: Partial<AllegroErrorItem>[],
): string {
  const details = allegroErrors
    .map(({ code, message, userMessage, path }) => {
      let text = userMessage || message || "Nieznany błąd";
      if (path) text += ` (pole: ${path})`;
      if (code && !["VALIDATION_ERROR", "INVALID_INPUT"].includes(code)) {
        text += ` [${code}]`;
      }
      return text;
    })
    .join("; ");

  return details ? `${baseMessage}: ${details}` : baseMessage;
}
