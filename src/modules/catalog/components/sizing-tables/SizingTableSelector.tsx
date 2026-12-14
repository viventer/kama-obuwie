import SingleSearchSelect from "@/modules/catalog/components/form/SingleSearchSelect";
import { useCatalogList } from "../CatalogListsProvider";

export default function SizingTableSelector({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string | undefined;
}) {
  const options = useCatalogList("sizingTables").map((tbl) => ({
    label: tbl.name,
    value: tbl.id,
  }));

  return (
    <SingleSearchSelect
      label="Tabela rozmiarów"
      value={value}
      onChange={onChange}
      options={options}
    />
  );
}
