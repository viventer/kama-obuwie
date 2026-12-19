import SubpageHeading from "@/components/admin/SubpageHeading";
import ReturnCard from "@/modules/returns/components/panel/card/ReturnCard";
import ReturnsList from "@/modules/returns/components/panel/list/ReturnsList";
import { getNextToDo } from "@/modules/returns/return-tabs";
import {
  getReturnCard,
  getReturnsList,
} from "@/modules/returns/server/queries";
import { requirePageUser } from "@/server/auth/guards";
import { AppError } from "@/server/errors";

export const revalidate = 0;

/** `?return=<id>` opens the card of a store return over the list. */
export default async function ReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ return?: string }>;
}) {
  const actor = await requirePageUser();

  const { return: openId } = await searchParams;
  const [list, card] = await Promise.all([
    getReturnsList(actor),
    openId
      ? getReturnCard(actor, openId).catch((error) => {
          if (error instanceof AppError && error.code === "NOT_FOUND") {
            return null;
          }
          throw error;
        })
      : null,
  ]);

  return (
    <>
      <SubpageHeading text="Zwroty" />
      <ReturnsList {...list} />
      {openId && (
        <ReturnCard
          key={openId}
          card={card}
          nextId={getNextToDo(list.rows, openId)}
        />
      )}
    </>
  );
}
