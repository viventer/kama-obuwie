import Link from "next/link";
import type { DraftListData } from "@/modules/drafts/types";

/** The shell of the screen "Wystawianie": C1 gives it the drop area, the marks of the stages and the menus. */
export default function DraftList({ data }: { data: DraftListData }) {
  if (data.drafts.length === 0 && data.imports.length === 0)
    return <p className="text-muted-foreground">Nie ma wersji roboczych.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {data.imports.map(({ import: { id, createdAt }, photoCount }) => (
        <li key={id}>
          <Link href={`/admin-panel/drafts/import/${id}`} className="underline">
            Import z {new Date(createdAt).toLocaleDateString("pl-PL")}
          </Link>{" "}
          ({photoCount})
        </li>
      ))}
      {data.drafts.map(({ draft }) => (
        <li key={draft.id}>
          <Link href={`/admin-panel/drafts/${draft.id}`} className="underline">
            {draft.brand} {draft.manufacturerCode}
          </Link>
        </li>
      ))}
    </ul>
  );
}
