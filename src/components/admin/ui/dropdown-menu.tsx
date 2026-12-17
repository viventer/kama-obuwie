import {
  DropdownMenuContent as BaseDropdownMenuContent,
  DropdownMenuSubContent as BaseDropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Every list and popup in the panel has the card's colour; the store keeps --popover.
function DropdownMenuContent({
  className,
  ...props
}: React.ComponentProps<typeof BaseDropdownMenuContent>) {
  return (
    <BaseDropdownMenuContent className={cn("bg-card", className)} {...props} />
  );
}

function DropdownMenuSubContent({
  className,
  ...props
}: React.ComponentProps<typeof BaseDropdownMenuSubContent>) {
  return (
    <BaseDropdownMenuSubContent
      className={cn("bg-card", className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
export { DropdownMenuContent, DropdownMenuSubContent };
