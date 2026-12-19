import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import ReturnsDataTable from "@/modules/returns/components/tables/ReturnsDataTable";
import type { ReturnsList as ReturnsListData } from "@/modules/returns/schemas";

/**
 * F8 P1 replaces this body with the table of both sources. Until then the Allegro table works as before. A store row
 * opens the card with `?return=<id>` in the address; an Allegro row keeps its own refund form and dialog.
 */
export default function ReturnsList({ rows, allegroFailed }: ReturnsListData) {
  return (
    <>
      {allegroFailed && (
        <Alert variant="destructive" role="alert">
          <p>
            Nie udało się pobrać zwrotów z Allegro.{" "}
            <Link href="/admin-auth/allegro-connect" className="underline">
              Sprawdź połączenie z Allegro
            </Link>
          </p>
        </Alert>
      )}
      <ReturnsDataTable
        returns={rows.flatMap((row) =>
          row.source === "ALLEGRO" ? row.allegroReturn : [],
        )}
      />
    </>
  );
}
