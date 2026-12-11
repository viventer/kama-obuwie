import { redirect } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import ReturnsDataTable from "@/modules/returns/components/tables/ReturnsDataTable";
import {
  addOrdersToReturns,
  getAllegroReturns,
} from "@/modules/returns/server/queries";
import { requirePageUser } from "@/server/auth/guards";
import { logError } from "@/server/errors";

export const revalidate = 0;

export default async function ReturnsPage() {
  const actor = await requirePageUser();

  const allegroReturns = await getAllegroReturns(actor).catch((error) => {
    logError("returns.list", error);
    redirect("/admin-auth/allegro-connect");
  });
  const returns = await addOrdersToReturns(actor, allegroReturns);

  return (
    <>
      <SubpageHeading text="Zwroty" />
      <ReturnsDataTable returns={returns} />
    </>
  );
}
