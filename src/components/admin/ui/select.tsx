import { SelectTrigger as BaseSelectTrigger } from "@/components/ui/select";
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

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectValue,
} from "@/components/ui/select";
export { SelectTrigger };
