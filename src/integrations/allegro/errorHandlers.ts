import { AppError } from "@/server/errors";
import { invalidateAllegroTokenCacheInternal } from "./tokenCache";

// Moved; re-exported until checkout and shipping import the new paths.
export { handleInpostApiError } from "../inpost/errors";
export { handleP24ApiError } from "../p24/errors";

export interface AllegroErrorItem {
  code: string;
  message: string;
  userMessage?: string | null;
  details?: string | null;
  path?: string | null;
}

const STEP_NAMES: Record<string, string> = {
  shipment_creation: "podczas tworzenia przesyłki",
  shipment_status_check: "podczas sprawdzania statusu przesyłki",
  shipment_creation_failed: "przesyłka nie została utworzona",
  shipment_details: "podczas pobierania szczegółów przesyłki",
  label_download: "podczas pobierania etykiety",
  file_storage: "podczas zapisywania etykiety",
  offer_creation: "podczas tworzenia oferty",
};

export function formatAllegroError(
  baseMessage: string,
  allegroErrors: Partial<AllegroErrorItem>[],
  step?: string,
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

  const message = details ? `${baseMessage}: ${details}` : baseMessage;
  return step ? `${message} (błąd ${STEP_NAMES[step] || step})` : message;
}

/** The message for a failed request from the browser to our API. */
export function handleApiError(error: unknown, defaultMessage: string): string {
  const { response, message } = (error ?? {}) as {
    response?: {
      data?: {
        errors?: unknown;
        message?: string;
        details?: { step?: string };
      };
    };
    message?: string;
  };
  if (!response?.data) return message || defaultMessage;
  const { errors, details } = response.data;
  if (Array.isArray(errors)) {
    return formatAllegroError(defaultMessage, errors, details?.step);
  }
  return response.data.message || defaultMessage;
}

/**
 * For the code that still calls Allegro with axios: turns its error into one with `allegroErrors` and `status`.
 * New code uses `allegroRequest`. The response body is not logged and `error_description` is not passed on, because
 * Allegro can quote the token there.
 */
export function handleAllegroApiError(
  error: unknown,
  defaultMessage: string,
): never {
  if (error instanceof AppError) throw error;
  const { response, request, message } = (error ?? {}) as {
    response?: { status: number; data?: unknown };
    request?: unknown;
    message?: string;
  };
  if (!response) {
    throw new Error(
      request
        ? "Brak odpowiedzi z serwera Allegro"
        : `Nieoczekiwany błąd: ${message}`,
    );
  }

  const { status } = response;
  if (status === 401) invalidateAllegroTokenCacheInternal();
  const body = (
    response.data && typeof response.data === "object" ? response.data : {}
  ) as { error?: string; errors?: AllegroErrorItem[] };
  console.error(
    `${defaultMessage} Allegro HTTP ${status}`,
    body.error ?? body.errors?.map(({ code, path }) => ({ code, path })),
  );

  if (status === 401 && body.error) {
    throw Object.assign(new Error(`Błąd autoryzacji: ${body.error}`), {
      status,
      allegroErrors: [
        {
          code: body.error,
          message: body.error,
          userMessage: "Błąd autoryzacji. Sprawdź połączenie z Allegro.",
          details: "",
          path: null,
        },
      ],
    });
  }
  throw Object.assign(new Error(`Błąd Allegro: ${status}`), {
    status,
    allegroErrors: body.errors ?? [
      {
        code: "UNKNOWN_ERROR",
        message: "Nieznany błąd API",
        userMessage: "Wystąpił nieoczekiwany błąd w API Allegro",
        details: body.error ?? JSON.stringify(response.data),
        path: null,
      },
    ],
  });
}
