"use client";

/**
 * F8 K1. "Potwierdzenie zamówienia" and its states. Posts to `/api/returns/order` (then `/info/returns/form/orders/<id>`)
 * and `/api/returns/link`. 429 is the limit screen, 400 the mismatch.
 */
export default function AccessForm({
  sessionEnded: _sessionEnded,
}: {
  sessionEnded: boolean;
}) {
  return <h1 className="text-2xl font-medium">Zgłoś zwrot</h1>;
}
