"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import {
  RootCategory,
  SHOE_ROOT_CATEGORIES,
  SHOE_ROOT_LABELS,
} from "@/modules/catalog/schemas";
import { useStoreSearch } from "./StoreSearchContext";

export default function SearchRootCategoryToggle({
  className,
}: {
  className?: string;
}) {
  const { rootCategory, setRootCategory } = useStoreSearch();

  return (
    <ToggleGroup
      type="single"
      value={rootCategory ?? ""}
      onValueChange={(value) => {
        if (!value) {
          setRootCategory(undefined);
          return;
        }
        setRootCategory(value as RootCategory);
      }}
      className={cn("w-full justify-start gap-1 flex-wrap", className)}
    >
      {SHOE_ROOT_CATEGORIES.map((root) => (
        <ToggleGroupItem
          key={root}
          value={root}
          className="rounded-xs px-3 h-9 text-sm data-[state=on]:bg-primary data-[state=on]:text-primary-foreground bg-foreground/10"
        >
          {SHOE_ROOT_LABELS[root]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
