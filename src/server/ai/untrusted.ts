import "server-only";

/**
 * A block of data for a prompt: texts from the catalog, from customers and from answers. The block says that it is data
 * and not a command, and the text cannot close it.
 */
export function untrusted(_label: string, _text: string): string {
  throw new Error("not implemented");
}
