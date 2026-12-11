import { notFound, redirect } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import ReturnsDataTable from "@/modules/returns/components/tables/ReturnsDataTable";
import { getAllegroReturns } from "@/modules/returns/server/returns";
import { requirePageUser } from "@/server/auth/guards";

export const revalidate = 0;

export default async function ReturnsPage() {
  await requirePageUser();

  let returnsResponse;

  try {
    returnsResponse = await getAllegroReturns();
  } catch (err) {
    console.error("Błąd podczas pobierania zwrotów z Allegro:", err);
    redirect("/admin-auth/allegro-connect");
  }

  if (!returnsResponse) {
    notFound();
  }

  const allReturns = returnsResponse.AL1;

  return (
    <>
      <SubpageHeading text="Zwroty" />
      <ReturnsDataTable returns={allReturns} />
    </>
  );
}
