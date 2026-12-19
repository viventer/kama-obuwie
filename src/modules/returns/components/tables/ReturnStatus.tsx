import { cn } from "@/lib/utils";
import type { ReturnRow } from "@/modules/returns/schemas";
import { STORE_RETURN_STATUS_LABELS } from "@/modules/returns/status";
import { dayLabel, STATUS_TONES } from "../panel/list/labels";

/** The status with its extra text and the day it got it: "stan nie wrócił, dziś". */
export default function ReturnStatus({
  row,
  now,
}: {
  row: Pick<ReturnRow, "status" | "detail" | "statusChangedAt">;
  now: number;
}) {
  return (
    <>
      <span
        className={cn(
          "inline-block rounded-xs bg-secondary/50 px-2 py-1 text-xs font-medium whitespace-nowrap",
          STATUS_TONES[row.status],
        )}
      >
        {STORE_RETURN_STATUS_LABELS[row.status]}
      </span>
      <span className="mt-1 block text-muted-foreground">
        {row.detail && `${row.detail}, `}
        {dayLabel(row.statusChangedAt, now)}
      </span>
    </>
  );
}
