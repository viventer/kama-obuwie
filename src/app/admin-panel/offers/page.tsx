import SubpageHeading from "@/components/admin/SubpageHeading";
import OffersDataTable from "@/modules/offers/components/tables/OffersDataTable";
import {
  getOffers,
  getSizesInPublication,
} from "@/modules/offers/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function OffersPage() {
  const actor = await requirePageUser();

  const [offers, sizesInPublication] = await Promise.all([
    getOffers(actor),
    getSizesInPublication(actor),
  ]);
  offers.sort((a, b) => {
    if (a.signature < b.signature) return -1;
    if (a.signature > b.signature) return 1;
    return 0;
  });

  return (
    <>
      <SubpageHeading text="Oferty" />
      <OffersDataTable data={offers} sizesInPublication={sizesInPublication} />
    </>
  );
}
