import "server-only";

/**
 * For errors thrown by the code of a task (`build`, `output`, `check`, `onResult`): their text can quote the input or
 * the answer, e.g. a conversation. The log gets the name and the place only.
 */
export function withoutMessage(error: unknown): Error {
  const safe = new Error();
  safe.name = error instanceof Error ? error.name : typeof error;
  const frames = (error instanceof Error ? (error.stack ?? "") : "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line));
  safe.stack = [safe.name, ...frames].join("\n");
  return safe;
}
