import {
  SelectContent as BaseSelectContent,
  SelectTrigger as BaseSelectTrigger,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// Same height and text as the panel Input.
function SelectTrigger({
  className,
  ...props
}: React.ComponentProps<typeof BaseSelectTrigger>) {
  return (
    <BaseSelectTrigger
      className={cn("h-8 py-1 md:text-sm", className)}
      {...props}
    />
  );
}

// The card's colour like every panel list, and the field's width: a longer option wraps.
function SelectContent({
  className,
  ...props
}: React.ComponentProps<typeof BaseSelectContent>) {
  return (
    <BaseSelectContent
      className={cn("w-(--radix-select-trigger-width) bg-card", className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectValue,
} from "@/components/ui/select";
export { SelectContent, SelectTrigger };
