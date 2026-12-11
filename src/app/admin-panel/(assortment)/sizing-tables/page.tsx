import SubpageHeading from "@/components/admin/SubpageHeading";
import SizingTablesDataTable from "@/modules/catalog/components/sizing-tables/SizingTablesDataTable";
import { SizingTableWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 0;

export default async function SizingTablesPage() {
  await requirePageUser();

  const sizingTables =
    await getDocumentsFromAdminDB<SizingTableWithId>("sizingTables");

  return (
    <>
      <SubpageHeading text="Tabele rozmiarów" />

      <SizingTablesDataTable data={sizingTables} />
    </>
  );
}
