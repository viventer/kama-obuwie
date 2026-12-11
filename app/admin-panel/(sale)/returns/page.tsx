import { notFound, redirect } from "next/navigation";
import SubpageHeading from "@/components/adminPanel/global/SubpageHeading";
import ReturnsDataTable from "@/components/adminPanel/returns/tables/ReturnsDataTable";
import { getAllegroReturns } from "@/server-actions/allegro/returns";
import { requirePageUser } from "@/server-actions/auth/pageUser";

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
