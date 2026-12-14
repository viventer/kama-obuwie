import type { ItemFix } from "./types";

/** The data is wrong, so a repeat gives the same result: the item fails at once with the reason and the place to fix it. */
export class DataError extends Error {
  readonly reason: string;
  readonly fix: ItemFix;

  constructor(reason: string, fix: ItemFix) {
    super(reason);
    this.name = "DataError";
    this.reason = reason;
    this.fix = fix;
  }
}

/** The operation surely did not happen (e.g. 429): the engine tries again later. Any other error means the outcome is unknown. */
export class RetryableError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(reason);
    this.name = "RetryableError";
    this.reason = reason;
  }
}

const MAX_REASON_LENGTH = 300;
const EMAIL = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+/g;
/** Polish numbers: 9 digits, optionally in groups and after +48 or 0048, not part of a longer number. */
const PHONE =
  /(?<![\d+])(?:(?:\+|00)48[\s-]?)?\d{3}[\s-]?\d{3}[\s-]?\d{3}(?!\d)/g;
/** A token or a key, e.g. Allegro quotes the refresh token in an OAuth error. */
const TOKEN = /[A-Za-z0-9_.-]{32,}/g;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * A reason from a service before it is saved (spec §5.3), for items and automatic tasks: without e-mails and phone
 * numbers of customers and without tokens, at most 300 characters. Order, offer and shipment numbers stay: they tell a
 * person what to fix.
 */
export function sanitizeReason(reason: string): string {
  const clean = reason
    .replace(EMAIL, "[e-mail]")
    .replace(TOKEN, (match) => (UUID.test(match) ? match : "[token]"))
    .replace(PHONE, "[telefon]")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > MAX_REASON_LENGTH
    ? `${clean.slice(0, MAX_REASON_LENGTH - 1)}…`
    : clean;
}
