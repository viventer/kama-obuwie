"use client";

import { ExternalLink, LoaderCircle, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { disableRenewalAction } from "@/modules/promotions/actions";
import type { RenewalWarning } from "@/modules/promotions/schemas";
import { offerCount, pln, polishDate } from "./format";
import { STATUS_ID } from "./highlight-actions";

/** Where the seller switches a renewal off. The list of offers: the address of a single one is not documented. */
const SALES_CENTER = "https://salescenter.allegro.com/my-assortment";

/** What is wrong with one highlight, in plain words. */
function describe({ renewsOn, costGrosze, source }: RenewalWarning): string {
  const when = renewsOn ? ` ${polishDate(renewsOn)}` : "";
  const price = costGrosze === null ? "" : ` za ${pln(costGrosze)}`;
  if (source === "allegro")
    return `Allegro odnowi to wyróżnienie${when}${price}. Wyłącz odnowienie na Allegro.`;
  if (renewsOn === null)
    return "Nie wiadomo, czy odnowienie jest wyłączone. Sprawdź na Allegro albo spróbuj wyłączyć je tutaj.";
  return `Bez potwierdzenia Allegro odnowi to wyróżnienie${when}${price}.`;
}

/**
 * Highlights that Allegro will renew for money, or whose end nobody confirmed. The panel can switch the renewal off
 * only for the ones it started; one from Allegro is switched off on Allegro.
 */
export default function RenewalWarnings({
  renewals,
}: {
  renewals: RenewalWarning[];
}) {
  const run = useRunAction();
  const { showToast } = useToast();
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(new Set<string>());

  if (renewals.length === 0) return null;

  const disable = async (offerId: string) => {
    if (inFlight.current.has(offerId)) return;
    inFlight.current.add(offerId);
    setBusy(new Set(inFlight.current));
    const result = await run(
      disableRenewalAction({ offerId }),
      "Nie udało się wyłączyć odnowienia",
    );
    inFlight.current.delete(offerId);
    setBusy(new Set(inFlight.current));
    // The action refreshes the page: a warning that is settled is gone from the list.
    if (result) {
      showToast("Odnowienie wyłączone", "success");
      // The button is gone, and the focus with it.
      document.getElementById(STATUS_ID)?.focus({ preventScroll: true });
    }
  };

  return (
    <Alert variant="destructive" role="alert" className="mb-4 items-start">
      <TriangleAlert className="mt-0.5" aria-hidden />
      <div className="min-w-0 grow">
        <p className="font-medium">
          Wygaśnięcie niepotwierdzone: {offerCount(renewals.length)}
        </p>
        <ul className="m-0 mt-2 list-none space-y-2 p-0">
          {renewals.map((renewal) => (
            <li
              key={renewal.offerId}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"
            >
              <div className="min-w-0">
                <b className="font-medium">{renewal.name}</b>
                <br />
                {describe(renewal)}
              </div>
              {renewal.source === "panel" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={busy.has(renewal.offerId)}
                  aria-label={`Ponów wyłączenie odnowienia: ${renewal.name}`}
                  onClick={() => disable(renewal.offerId)}
                >
                  {busy.has(renewal.offerId) && (
                    <LoaderCircle
                      className="animate-spin motion-reduce:animate-none"
                      aria-hidden
                    />
                  )}
                  Ponów wyłączenie odnowienia
                </Button>
              ) : (
                <Button asChild size="sm" variant="outline">
                  <a href={SALES_CENTER} target="_blank" rel="noreferrer">
                    Otwórz Sales Center
                    <span className="sr-only">: {renewal.name}</span>
                    <ExternalLink aria-hidden />
                  </a>
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Alert>
  );
}
