import { variantName } from "@/modules/drafts/colors";
import type { ImportData } from "@/modules/drafts/types";

/** The shell of the import: I1 gives it uploading, arranging and approving. */
export default function ImportScreen({ data }: { data: ImportData }) {
  return (
    <ul className="flex flex-col gap-2">
      {data.import.cards.map(({ id, brand, manufacturerCode, groups }) => (
        <li key={id}>
          {brand || "bez marki"} {manufacturerCode || "bez kodu"}:{" "}
          {groups
            .map(
              (group) =>
                `${variantName(group) || "bez koloru"} (${group.photoIds.length})`,
            )
            .join(", ")}
        </li>
      ))}
    </ul>
  );
}
