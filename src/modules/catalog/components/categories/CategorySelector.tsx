import { Dispatch, SetStateAction, useEffect } from "react";
import SingleSelect from "@/components/admin/form/SingleSelect";
import { RootCategory } from "@/modules/catalog/schemas";
import { useCatalogList } from "../CatalogListsProvider";

export default function CategorySelector({
  value,
  onChange,
  rootCategory,
  setAllegroCategoryId,
  disabled = false,
}: {
  value: string | undefined;
  onChange: (value: string) => void;
  rootCategory: RootCategory | undefined;
  setAllegroCategoryId: Dispatch<SetStateAction<string | undefined>>;
  disabled?: boolean;
}) {
  const categories = useCatalogList("categories").filter(
    (category) => rootCategory && category.rootCategory === rootCategory,
  );

  useEffect(() => {
    const allegroCategoryId = categories.find(
      (category) => category.id === value,
    )?.allegroCategoryId;

    if (allegroCategoryId) {
      setAllegroCategoryId(allegroCategoryId);
    }
  }, [value]);

  return (
    <div className={`${categories.length > 0 ? "block" : "hidden"}`}>
      <SingleSelect
        label="Kategoria"
        onChange={onChange}
        value={value}
        availableOptions={categories.map((category) => ({
          name: category.name,
          value: category.id,
        }))}
        disabled={disabled}
      />
    </div>
  );
}
