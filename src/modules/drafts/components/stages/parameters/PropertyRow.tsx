import { Label } from "@/components/ui/label";
import type { StageField } from "@/modules/drafts/stages";

/**
 * A name and its control in one line, two cells of the parent's grid (`PROPERTY_GRID`): the names make one column as
 * wide as the longest of them, and the controls start where it ends.
 */
/** Of the parent of the rows. A name longer than 20rem wraps. */
export const PROPERTY_GRID =
  "grid grid-cols-[fit-content(20rem)_minmax(0,1fr)] gap-x-6 gap-y-4";

export default function PropertyRow({
  id,
  name,
  isOptional = false,
  field,
  children,
}: {
  /** Of the control, for the label. */
  id: string;
  name: string;
  isOptional?: boolean;
  field: StageField;
  children: React.ReactNode;
}) {
  return (
    <div
      data-field={field}
      className="col-span-2 grid min-h-11 grid-cols-subgrid items-center"
    >
      <Label
        htmlFor={id}
        className="flex-col items-start gap-0 text-sm font-normal"
      >
        {name}
        {isOptional && (
          <span className="text-xs text-muted-foreground">opcjonalny</span>
        )}
      </Label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
