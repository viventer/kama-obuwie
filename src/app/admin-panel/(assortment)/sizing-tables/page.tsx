import SubpageHeading from "@/components/admin/SubpageHeading";
import SizingTablesDataTable from "@/modules/catalog/components/sizing-tables/SizingTablesDataTable";
import { listSizingTables } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function SizingTablesPage() {
  const actor = await requirePageUser();

  const sizingTables = await listSizingTables(actor);

  return (
    <>
      <SubpageHeading text="Tabele rozmiarów" />

      <SizingTablesDataTable data={sizingTables} />
    </>
  );
}
