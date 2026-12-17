"use client";

import Link from "next/link";
import { Button } from "@/components/admin/ui/button";
import { publicationState } from "@/modules/drafts/publicationState";
import type { DraftListItem } from "@/modules/drafts/types";
import { useOpenModels } from "../card/openModels";
import { modelName } from "../card/summaries";

const LIST = "/admin-panel/drafts";

/** The next open model that somebody can work on, or the list. */
export default function NextModel({
  models,
  currentId,
}: {
  models: DraftListItem[] | undefined;
  currentId: string;
}) {
  const openIds = useOpenModels();
  const next = openIds
    .filter((id) => id !== currentId)
    .flatMap((id) => models?.find(({ draft }) => draft.id === id) ?? [])
    .find(
      ({ draft, lock, publication }) =>
        lock?.kind !== "other" &&
        !draft.waitsForDraft &&
        publicationState(publication) === null,
    );
  return (
    <Button asChild variant="outline">
      {next ? (
        <Link href={`${LIST}/${next.draft.id}`}>
          Następny: {modelName(next.draft)}
        </Link>
      ) : (
        <Link href={LIST}>Wróć do listy</Link>
      )}
    </Button>
  );
}
