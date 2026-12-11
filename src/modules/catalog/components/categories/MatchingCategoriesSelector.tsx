import MultipleSearchSelect from "@/modules/catalog/components/form/MultipleSearchSelect";
import { RootCategory } from "@/modules/catalog/schemas";
import { useCatalogList } from "../CatalogListsProvider";

export default function MatchingCategoriesSelector({
  value,
  onChange,
  rootCategory,
  mainCategoryId,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  rootCategory: RootCategory | undefined;
  mainCategoryId: string | undefined;
}) {
  const categories = useCatalogList("categories").filter(
    (category) =>
      rootCategory &&
      category.rootCategory === rootCategory &&
      category.id !== mainCategoryId,
  );

  return (
    <div className={`${categories.length > 0 ? "block" : "hidden"}`}>
      <MultipleSearchSelect
        label="Pasujące kategorie"
        onChange={onChange}
        value={value}
        options={categories.map((category) => ({
          label: category.name,
          value: category.id,
        }))}
      />
    </div>
  );
}
