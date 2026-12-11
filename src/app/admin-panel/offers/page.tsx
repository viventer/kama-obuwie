import SubpageHeading from "@/components/admin/SubpageHeading";
import OffersDataTable from "@/modules/offers/components/tables/OffersDataTable";
import { OfferWithId } from "@/modules/offers/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 0;

export default async function OffersPage() {
  await requirePageUser();

  const offers = await getDocumentsFromAdminDB<OfferWithId>("offers");
  offers?.sort((a, b) => {
    if (a.signature < b.signature) return -1;
    if (a.signature > b.signature) return 1;
    return 0;
  });

  return (
    <>
      <SubpageHeading text="Oferty" />
      <OffersDataTable data={offers || null} />
    </>
  );
}
