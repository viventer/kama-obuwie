import {
  ToggleGroup as BaseToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group";

// Items take the group's size, so the panel default makes every item 32 px.
function ToggleGroup({
  size = "sm",
  ...props
}: React.ComponentProps<typeof BaseToggleGroup>) {
  return <BaseToggleGroup size={size} {...props} />;
}

export { ToggleGroup, ToggleGroupItem };
