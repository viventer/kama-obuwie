import { Info } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import type { DraftListItem } from "@/modules/drafts/types";
import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";
import NextModel from "./NextModel";
import PublishedModel from "./PublishedModel";

/** The card of a draft that does not exist: published, deleted or never there. */
export default function DraftGone({
  id,
  published,
  models,
}: {
  id: string;
  /** The action from the address, when it made everything. */
  published: { action: ActionSummary; items: ActionItem[] } | null;
  models: DraftListItem[];
}) {
  if (published)
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-medium">{published.action.title}</h1>
        <PublishedModel {...published}>
          <NextModel models={models} currentId={id} />
        </PublishedModel>
      </div>
    );
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-xl font-medium">Nie ma tej wersji roboczej</h1>
      <Alert>
        <Info aria-hidden />
        Model został wystawiony albo ktoś usunął jego wersję roboczą. Wystawione
        modele są na liście ofert.
      </Alert>
      <NextModel models={models} currentId={id} />
    </div>
  );
}
