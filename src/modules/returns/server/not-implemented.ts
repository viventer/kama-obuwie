import "server-only";

/** Body of an operation that wave 1 of F8 writes. Delete this file with its last use. */
export function notImplemented(operation: string): never {
  throw new Error(`Not implemented: ${operation}`);
}
