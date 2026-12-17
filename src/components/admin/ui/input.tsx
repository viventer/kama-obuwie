import { Input as BaseInput } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// 32 px like the panel buttons; 14 px text from md up, 16 px below so iOS does not zoom in on focus.
function Input({
  className,
  ...props
}: React.ComponentProps<typeof BaseInput>) {
  return <BaseInput className={cn("h-8 md:text-sm", className)} {...props} />;
}

export { Input };
