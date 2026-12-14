import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  SHOE_ROOT_CATEGORIES,
  SHOE_ROOT_LABELS,
  type ShoeRootCategory,
} from "@/modules/catalog/schemas";

export default function ProductSeriesRootCategorySelector({
  selectedRootCategory,
  setSelectedRootCategory,
  className,
}: {
  selectedRootCategory: ShoeRootCategory;
  setSelectedRootCategory: (rootCategory: ShoeRootCategory) => void;
  className?: string;
}) {
  return (
    <Tabs
      defaultValue={selectedRootCategory}
      value={selectedRootCategory}
      onValueChange={(value) =>
        setSelectedRootCategory(value as ShoeRootCategory)
      }
      className={className}
    >
      <TabsList>
        {SHOE_ROOT_CATEGORIES.map((root) => (
          <TabsTrigger key={root} value={root}>
            <p className="text-base">{SHOE_ROOT_LABELS[root]}</p>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
