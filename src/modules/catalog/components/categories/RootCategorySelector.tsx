import SingleSelect from "@/components/admin/form/SingleSelect";
import { RootCategory, RootCategoryValues } from "@/modules/catalog/schemas";

export default function RootCategorySelector({
  onChange,
  value,
  defaultValue,
  disabled = false,
}: {
  onChange: (value: string) => void;
  value: RootCategory | undefined;
  defaultValue?: RootCategory;
  disabled?: boolean;
}) {
  return (
    <SingleSelect
      label="Kategoria główna"
      value={value}
      defaultValue={defaultValue}
      onChange={onChange}
      availableOptions={RootCategoryValues.map((rootCategory) => ({
        name: rootCategory,
        value: rootCategory,
      }))}
      disabled={disabled}
    />
  );
}
