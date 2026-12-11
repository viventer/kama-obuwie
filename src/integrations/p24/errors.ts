const USER_MESSAGES: Record<string, string> = {
  "Invalid input data": "Nieprawidłowe dane wejściowe",
  "Incorrect authentication": "Błąd autoryzacji",
};

/** Turns an axios error from the P24 API into an error with `p24Errors` and `status`. */
export function handleP24ApiError(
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
        ? "Brak odpowiedzi z serwera Przelewy24"
        : `Nieoczekiwany błąd: ${message}`,
    );
  }

  const { status } = response;
  console.error("P24 Status:", status);
  console.error("P24 Body:", JSON.stringify(response.data, null, 2));

  const body = (
    response.data && typeof response.data === "object" ? response.data : {}
  ) as { error?: string; code?: string | number };
  if (body.error) {
    const userMessage = USER_MESSAGES[body.error] || body.error;
    throw Object.assign(new Error(`Błąd Przelewy24: ${userMessage}`), {
      status,
      p24Errors: [{ code: body.code, message: body.error, userMessage }],
    });
  }
  throw Object.assign(new Error(`Błąd Przelewy24: ${status}`), {
    status,
    p24Errors: [
      {
        code: status,
        message: defaultMessage,
        userMessage: "Wystąpił nieoczekiwany błąd w API Przelewy24",
      },
    ],
  });
}
