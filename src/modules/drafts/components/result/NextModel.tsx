"use client";

import Link from "next/link";
import { Button } from "@/components/admin/ui/button";
import { draftName } from "@/modules/drafts/modelKey";
import type { DraftListItem } from "@/modules/drafts/types";
import { nextOpenModel, useOpenModels } from "../card/openModels";

const LIST = "/admin-panel/drafts";

/** The next open model that somebody can work on, or the list. */
export default function NextModel({
  models,
  currentId,
}: {
  models: DraftListItem[] | undefined;
  currentId: string;
}) {
  const next = nextOpenModel(useOpenModels(), models, currentId);
  return (
    <Button asChild variant="outline">
      {next ? (
        <Link href={`${LIST}/${next.draft.id}`}>
          Następny: {draftName(next.draft)}
        </Link>
      ) : (
        <Link href={LIST}>Wróć do listy</Link>
      )}
    </Button>
  );
}
