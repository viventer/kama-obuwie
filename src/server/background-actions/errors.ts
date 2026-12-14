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
