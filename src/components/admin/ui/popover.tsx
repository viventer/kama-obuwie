import { PopoverContent as BasePopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// Every list and popup in the panel has the card's colour; the store keeps --popover.
function PopoverContent({
  className,
  ...props
}: React.ComponentProps<typeof BasePopoverContent>) {
  return <BasePopoverContent className={cn("bg-card", className)} {...props} />;
}

export {
  Popover,
  PopoverAnchor,
  PopoverTrigger,
} from "@/components/ui/popover";
export { PopoverContent };
