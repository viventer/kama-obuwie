import "server-only";

import { getInpostEnv } from "@/server/env";
import { AppError } from "@/server/errors";

const ERROR_TEXTS: Record<string, string> = {
  resource_not_found: "Zasób nie został znaleziony",
  access_forbidden: "Brak dostępu",
  invalid_parameter: "Nieprawidłowy parametr",
  validation_failed: "Walidacja nie powiodła się",
  offer_expired: "Oferta wygasła",
  no_carriers: "Nie masz podpisanej umowy z przewoźnikiem",
  carrier_unavailable:
    "Nie masz podpisanej umowy z przewoźnikiem świadczącym wybraną usługę wskazaną w atrybucie service",
  label_generation_failed: "Błąd generowania etykiety",
  label_template_not_found: "Nie znaleziono szablonu etykiety",
  invalid_action: "Przesyłka nie została opłacona",
};

export interface InpostErrorItem {
  code: string;
  /** The InPost description, or the Polish text of the code. */
  message: string;
  /** Field name to the codes of what is wrong with it. */
  details: Record<string, string[]> | null;
}

/** A refused InPost request. The message is in Polish and ready for the user; it holds no token and no raw response. */
export class InpostError extends AppError {
  /** 0 when InPost did not answer. */
  status: number;
  inpostErrors: InpostErrorItem[];

  constructor(
    message: string,
    status: number,
    inpostErrors: InpostErrorItem[] = [],
  ) {
    super("EXTERNAL", message);
    this.name = "InpostError";
    this.status = status;
    this.inpostErrors = inpostErrors;
  }
}

export interface InpostRequest {
  method?: "GET" | "POST";
  /** Path with a leading slash, e.g. `/v1/shipments/123`. */
  path: string;
  body?: unknown;
  /** What failed, in Polish: "Błąd podczas tworzenia przesyłki InPost". The InPost description follows it. */
  errorMessage: string;
  timeoutMs?: number;
}

/** The only way to call the InPost ShipX API. It does not check the panel session: the calling service authorizes. */
export async function inpostRequest<T>(request: InpostRequest): Promise<T> {
  return (await (await send(request)).json()) as T;
}

/** For the PDF label. */
export async function inpostRequestFile(
  request: InpostRequest,
): Promise<Buffer> {
  return Buffer.from(await (await send(request)).arrayBuffer());
}

async function send({
  method = "GET",
  path,
  body,
  errorMessage,
  timeoutMs = 60_000,
}: InpostRequest): Promise<Response> {
  const { NEXT_PUBLIC_INPOST_API_BASE_URL, INPOST_API_SHIPX } = getInpostEnv();

  let response: Response;
  try {
    response = await fetch(`${NEXT_PUBLIC_INPOST_API_BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${INPOST_API_SHIPX}`,
        Accept: "application/json, text/plain, */*",
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch {
    throw new InpostError(`${errorMessage}: brak odpowiedzi InPost`, 0);
  }
  if (response.ok) return response;

  const error = readError(await response.json().catch(() => null));
  throw new InpostError(
    error
      ? `${errorMessage}: ${describe(error)}`
      : `${errorMessage} (InPost: ${response.status})`,
    response.status,
    error ? [error] : [],
  );
}

function readError(body: unknown): InpostErrorItem | null {
  if (!body || typeof body !== "object") return null;
  if (!("error" in body) || typeof body.error !== "string") return null;
  const description =
    "description" in body && typeof body.description === "string"
      ? body.description
      : null;
  return {
    code: body.error,
    message: description || ERROR_TEXTS[body.error] || body.error,
    details: "details" in body ? readDetails(body.details) : null,
  };
}

function readDetails(details: unknown): Record<string, string[]> | null {
  if (!details || typeof details !== "object") return null;
  const result: Record<string, string[]> = {};
  for (const [field, codes] of Object.entries(details)) {
    if (Array.isArray(codes)) result[field] = codes.map(String);
  }
  return Object.keys(result).length > 0 ? result : null;
}

function describe({ code, message, details }: InpostErrorItem): string {
  const text = ERROR_TEXTS[code] ?? code;
  let full = message === text ? text : `${text}: ${message}`;
  if (details) {
    full += ` (${Object.entries(details)
      .map(([field, codes]) => `${field}: ${codes.join(", ")}`)
      .join("; ")})`;
  }
  return full;
}
