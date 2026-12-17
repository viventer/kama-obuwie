import "server-only";

import { AllegroError } from "@/integrations/allegro/client";
import { AppError } from "@/server/errors";

export const statusOf = (error: unknown): number | null =>
  error instanceof AllegroError ? error.status : null;

/**
 * Allegro surely did nothing, and the offers are not to blame, so the engine tries again: 429, the connection of the
 * account (after 401 the client takes a new token) and a token that could not be refreshed, with which nothing is sent.
 */
export function refusalOfAccount(error: unknown): string | null {
  if (error instanceof AppError && !(error instanceof AllegroError))
    return error.message;
  switch (statusOf(error)) {
    case 429:
      return "Allegro ogranicza teraz liczbę zapytań.";
    case 401:
      return "Allegro odrzuciło logowanie panelu. Sprawdź połączenie z Allegro.";
    case 403:
      return "Panel nie ma dostępu do zestawów na Allegro. Sprawdź połączenie z Allegro.";
    default:
      return null;
  }
}
