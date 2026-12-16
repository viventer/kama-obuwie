import { Label } from "@/components/ui/label";
import type { StageField } from "@/modules/drafts/stages";

/** A name and its control in one line. */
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
      className="flex min-h-11 items-center gap-2 border-b py-1"
    >
      <Label
        htmlFor={id}
        className="w-36 shrink-0 flex-col items-start gap-0 text-sm font-normal text-muted-foreground"
      >
        {name}
        {isOptional && <span className="text-xs">opcjonalny</span>}
      </Label>
      <div className="min-w-0 grow">{children}</div>
    </div>
  );
}
