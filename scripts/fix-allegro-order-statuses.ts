/**
 * Jednorazowo: zamówienia AL1 ze statusem NEW albo PROCESSING dostają status z Allegro, gdy tam są wysłane albo
 * anulowane. Do 2026-12 synchronizacja nie przenosiła statusu ustawionego w Allegro Sales Center.
 *
 * - zmienia tylko naszą bazę, do Allegro i do klienta nic nie idzie,
 * - nie ustawia `statusChangedAt`, więc zmienione zamówienia nie trafiają do „Wysłane · 24h” ani „Anulowane · 24h”,
 * - anulowane cofają sprzedaż w salesDaily (reconcileOrderSale), wysłane jej nie zmieniają (NEW i SENT liczą się tak samo),
 * - inne statusy z Allegro zostają bez zmian, skrypt tylko je zlicza; AL2 pomija (konto zamknięte).
 *
 * Bez flagi tylko czyta i wypisuje podsumowanie. Lista zmian trafia do pliku JSON (ścieżka na końcu), żeby dało się
 * cofnąć. Można uruchamiać ponownie: bierze tylko zamówienia, które nadal są NEW albo PROCESSING.
 *
 *   node --env-file=<plik env> --conditions=react-server --import tsx scripts/fix-allegro-order-statuses.ts [--confirm]
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AllegroError, allegroRequest } from "@/integrations/allegro/client";
import type { AllegroOrder, Order } from "@/modules/orders/schemas";
import { reconcileOrderSale } from "@/modules/stats/server/service";
import { adminDB } from "@/server/firebase";

const CONCURRENCY = 5;
const confirm = process.argv.includes("--confirm");

type Change = {
  orderId: string;
  allegroId: string;
  from: string;
  to: "SENT" | "CANCELLED";
  revenue: number;
};

async function readAllegroOrder(allegroId: string): Promise<AllegroOrder> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await allegroRequest<AllegroOrder>({
        path: `/order/checkout-forms/${allegroId}`,
        errorMessage: "Błąd podczas pobierania zamówienia z Allegro",
      });
    } catch (error) {
      const retry =
        error instanceof AllegroError &&
        (error.status === 429 || error.status === 0 || error.status >= 500);
      if (!retry || attempt >= 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2_000 * 2 ** attempt));
    }
  }
}

function targetStatus(allegro: AllegroOrder): "SENT" | "CANCELLED" | null {
  if (
    allegro.status === "CANCELLED" ||
    allegro.fulfillment?.status === "CANCELLED"
  )
    return "CANCELLED";
  if (allegro.fulfillment?.status === "SENT") return "SENT";
  return null;
}

async function main() {
  const snapshot = await adminDB
    .collection("orders")
    .where("fulfillment.status", "in", ["NEW", "PROCESSING"])
    .select("salesChannel", "allegroId", "fulfillment", "stats")
    .get();

  const skipped: Record<string, number> = {};
  const kept: Record<string, number> = {};
  const failed: { orderId: string; error: string }[] = [];
  const changes: Change[] = [];

  const candidates = snapshot.docs.filter((doc) => {
    const order = doc.data() as Partial<Order>;
    const ok = order.salesChannel === "AL1" && Boolean(order.allegroId);
    if (!ok) {
      const key = `${order.salesChannel ?? "?"}${order.allegroId ? "" : " bez allegroId"}`;
      skipped[key] = (skipped[key] ?? 0) + 1;
    }
    return ok;
  });
  console.log(
    `NEW/PROCESSING: ${snapshot.size}, AL1 do sprawdzenia: ${candidates.length}. ${confirm ? "ZAPIS" : "Tylko odczyt"}.`,
  );

  let done = 0;
  for (let index = 0; index < candidates.length; index += CONCURRENCY) {
    await Promise.all(
      candidates.slice(index, index + CONCURRENCY).map(async (doc) => {
        const order = doc.data() as Order;
        const allegroId = order.allegroId as string;
        try {
          const allegro = await readAllegroOrder(allegroId);
          const to = targetStatus(allegro);
          if (!to) {
            const key = `${allegro.status}/${allegro.fulfillment?.status ?? "-"}`;
            kept[key] = (kept[key] ?? 0) + 1;
            return;
          }

          const from = order.fulfillment?.status ?? "?";
          const revenue = order.stats?.counted ? (order.stats.revenue ?? 0) : 0;
          if (confirm) {
            // A dotted path keeps the other fulfillment fields Allegro gave on import.
            await doc.ref.update({ "fulfillment.status": to });
            if (to === "CANCELLED") await reconcileOrderSale(doc.id);
          }
          changes.push({ orderId: doc.id, allegroId, from, to, revenue });
        } catch (error) {
          if (error instanceof AllegroError && error.status === 404) {
            kept["brak w Allegro"] = (kept["brak w Allegro"] ?? 0) + 1;
            return;
          }
          failed.push({
            orderId: doc.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }),
    );
    done = Math.min(index + CONCURRENCY, candidates.length);
    if (done % 500 < CONCURRENCY) console.log(`${done}/${candidates.length}`);
  }

  const count = (to: Change["to"], from: string) =>
    changes.filter((change) => change.to === to && change.from === from).length;
  const cancelledRevenue = changes
    .filter((change) => change.to === "CANCELLED")
    .reduce((sum, change) => sum + change.revenue, 0);

  const file = join(tmpdir(), `allegro-status-fix-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify({ confirm, changes, failed }, null, 2));

  console.log(
    JSON.stringify(
      {
        written: confirm,
        toSent: {
          fromNew: count("SENT", "NEW"),
          fromProcessing: count("SENT", "PROCESSING"),
        },
        toCancelled: {
          fromNew: count("CANCELLED", "NEW"),
          fromProcessing: count("CANCELLED", "PROCESSING"),
          salesReversedPln: cancelledRevenue / 100,
        },
        keptByAllegroStatus: kept,
        skipped,
        failed: failed.length,
        log: file,
      },
      null,
      2,
    ),
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
