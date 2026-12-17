import { Label } from "@/components/ui/label";
import type { StageField } from "@/modules/drafts/stages";

/** Of the parent of the rows: two columns of parameters, one on a narrow screen. */
export const PROPERTY_GRID = "grid gap-x-8 gap-y-5 md:grid-cols-2";

/** A name above its control. */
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
    <div data-field={field} className="flex min-w-0 flex-col gap-3">
      <Label htmlFor={id} className="block text-sm font-normal leading-snug">
        {name}
        {isOptional && (
          <span className="text-muted-foreground"> (opcjonalny)</span>
        )}
      </Label>
      {children}
    </div>
  );
}
