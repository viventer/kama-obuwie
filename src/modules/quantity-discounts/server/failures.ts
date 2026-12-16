import "server-only";

import { z } from "zod";
import { AllegroError } from "@/integrations/allegro/client";
import { getAllegroCategoryPath } from "@/modules/catalog/server/queries";
import { AppError, logError } from "@/server/errors";

// What a person reads about a failed run (spec §4.3), and what goes to the log.

/** The background actions cut a longer reason. */
const MAX_REASON_LENGTH = 300;
const MAX_QUOTE_LENGTH = 120;

/** The lock is gone, so another run may work: stop at once and write nothing more. */
export class LockLostError extends Error {
  constructor() {
    super("The run of quantity discounts lost its lock");
    this.name = "LockLostError";
  }
}

/** A run that failed as a whole or in a category, with the ready reason. */
export class RunFailedError extends AppError {
  constructor(
    reason: string,
    /** False: the same run would end the same, and each try takes the good discounts away for a moment. */
    readonly retry: boolean,
  ) {
    super("EXTERNAL", reason);
    this.name = "RunFailedError";
  }
}

export type CategoryFailure = {
  categoryId: string;
  reason: string;
  /** The category should have a discount and has none now. */
  withoutDiscount: boolean;
  /** Allegro refused the new list for good and the old one is back: trying again tonight gives the same. */
  settled?: boolean;
};

const cut = (text: string, length: number): string =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

/** The words of Allegro. They can quote the whole list of offers. */
export const quoteAllegro = (userMessage: string): string =>
  `Allegro: „${cut(userMessage, MAX_QUOTE_LENGTH)}”`;

/** A safe reason in Polish without the full stop. `fallback`: for an error that says nothing to a person. */
export function reasonOf(error: unknown, fallback: string): string {
  if (error instanceof LockLostError) return "przebieg trwał za długo";
  if (error instanceof AllegroError) {
    // The other texts with status 0 are our own too: a list that does not add up.
    if (
      error.status === 0 &&
      !error.message.endsWith("brak odpowiedzi Allegro")
    )
      return error.message;
    if (error.status === 0 || error.status >= 500)
      return "Allegro nie odpowiedziało";
    if (error.status === 429) return "Allegro ogranicza teraz liczbę zapytań";
    const quote = error.allegroErrors.find((item) => item.userMessage);
    return quote?.userMessage
      ? quoteAllegro(quote.userMessage)
      : "Allegro odrzuciło zmianę";
  }
  return error instanceof AppError
    ? error.message.replace(/\.$/, "")
    : fallback;
}

/** Codes only: the message of Allegro can hold the whole list of offers, and that of Zod the data. */
export function logFailure(
  step: string,
  error: unknown,
  categoryId?: string,
): void {
  const operation = `quantityDiscounts.${step}`;
  if (error instanceof AllegroError || error instanceof z.ZodError) {
    const codes =
      error instanceof AllegroError
        ? [error.status, ...error.allegroErrors.map(({ code }) => code)]
        : error.issues.map(({ code, path }) => `${code}:${path.join(".")}`);
    console.error(
      [operation, error.name, categoryId, ...codes.slice(0, 5)]
        .filter((part) => part !== undefined)
        .join(" "),
    );
  } else logError(operation, error, categoryId);
}

const others = (count: number): string => {
  const few =
    [2, 3, 4].includes(count % 10) && Math.floor(count / 10) % 10 !== 1;
  return `${count} ${count === 1 ? "inna" : few ? "inne" : "innych"}`;
};

/**
 * The reason for the background actions, at most 300 characters: first the categories without a discount, then the
 * other failed ones, then why the run stopped. The reasons, and then the last names, give way when there is no room.
 */
export async function describeFailures(
  failures: CategoryFailure[],
  stopped: string | null,
): Promise<string> {
  const named = await Promise.all(
    failures.map(async (failure) => ({
      ...failure,
      name: await getAllegroCategoryPath(failure.categoryId),
    })),
  );
  const groups = [
    {
      title: "BEZ RABATU",
      items: named.filter(({ withoutDiscount }) => withoutDiscount),
    },
    {
      title: "Nieudane",
      items: named.filter(({ withoutDiscount }) => !withoutDiscount),
    },
  ].filter(({ items }) => items.length > 0);

  const render = (names: number, withReasons: boolean): string => {
    let left = names;
    const texts = groups.map(({ title, items }) => {
      const shown = items.slice(0, left);
      left -= shown.length;
      const hidden = items.length - shown.length;
      if (shown.length === 0) return `${title}: ${hidden}`;
      const list = shown
        .map(({ name, reason }) => (withReasons ? `${name} (${reason})` : name))
        .join(", ");
      return `${title}: ${list}${hidden > 0 ? ` i ${others(hidden)}` : ""}`;
    });
    return [...texts, ...(stopped ? [stopped] : [])].join(". ");
  };
  let text = render(named.length, true);
  for (let names = named.length; names > 0; names--) {
    if (text.length <= MAX_REASON_LENGTH) break;
    text = render(names, false);
  }
  return cut(text, MAX_REASON_LENGTH);
}
