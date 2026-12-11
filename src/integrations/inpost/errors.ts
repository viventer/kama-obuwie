const USER_MESSAGES: Record<string, string> = {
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

/** Turns an axios error from the InPost API into an error with `inpostErrors` and `status`. */
export function handleInpostApiError(
  error: unknown,
  defaultMessage: string,
): never {
  const { response, request, message } = (error ?? {}) as {
    response?: { status: number; data?: unknown };
    request?: unknown;
    message?: string;
  };
  if (!response) {
    throw new Error(
      request
        ? "Brak odpowiedzi z serwera InPost"
        : `Nieoczekiwany błąd: ${message}`,
    );
  }

  const { status } = response;
  console.error("InPost Status:", status);
  console.error("InPost Body:", JSON.stringify(response.data, null, 2));

  const body = (
    response.data && typeof response.data === "object" ? response.data : {}
  ) as {
    error?: string;
    description?: string;
    details?: Record<string, string[]>;
  };
  if (body.error) {
    const translated = USER_MESSAGES[body.error] || body.error;
    let userMessage = translated;
    if (body.description) userMessage += `: ${body.description}`;
    const details = Object.entries(body.details ?? {})
      .map(([field, errors]) => `${field}: ${[errors].flat().join(", ")}`)
      .join("; ");
    if (details) userMessage += ` (${details})`;

    throw Object.assign(new Error(`Błąd InPost: ${userMessage}`), {
      status,
      inpostErrors: [
        {
          code: body.error,
          message: body.description || translated,
          userMessage,
          details: body.details || null,
        },
      ],
    });
  }
  throw Object.assign(new Error(`Błąd InPost: ${status}`), {
    status,
    inpostErrors: [
      {
        code: "UNKNOWN_ERROR",
        message: defaultMessage,
        userMessage: "Wystąpił nieoczekiwany błąd w API InPost",
        details: JSON.stringify(response.data),
      },
    ],
  });
}
