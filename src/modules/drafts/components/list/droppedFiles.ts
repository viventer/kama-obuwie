/**
 * Files dropped on the list, on their way to the new import. A `File` cannot go through the address, and the module
 * stays in memory between the two screens of the panel. The screen of the import takes them once.
 */
const dropped = new Map<string, File[]>();

export const keepDroppedFiles = (importId: string, files: File[]) =>
  dropped.set(importId, files);

export function takeDroppedFiles(importId: string): File[] {
  const files = dropped.get(importId) ?? [];
  dropped.delete(importId);
  return files;
}
