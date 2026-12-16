"use client";

import { useRouter } from "next/navigation";
import { useRunAction } from "@/hooks/useRunAction";
import { createImportAction } from "@/modules/drafts/actions";
import { handOver } from "./uploadSession";

/**
 * A new import from the files dropped or chosen on the list: makes it, opens its screen and uploads there. Without files
 * the screen opens empty.
 */
export function useStartImport() {
  const router = useRouter();
  const run = useRunAction();

  return async (files: File[]): Promise<void> => {
    const result = await run(createImportAction(), "Nie utworzono importu");
    if (!result) return;
    handOver(result.data.id, files);
    router.push(`/admin-panel/drafts/import/${result.data.id}`);
  };
}
