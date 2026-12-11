import SizingTablesDataTable from "@/components/adminPanel/assortment/sizing-tables/SizingTablesDataTable";
import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { SizingTableWithId } from "@/firebase/schemas/productsSchemas";
import { requirePageUser } from "@/server-actions/auth/pageUser";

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
