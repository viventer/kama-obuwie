"use client";

import { Loader2Icon, RefreshCwIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { retrySizeOfferAction } from "../actions";
import { sizesWithoutOffer } from "../availability";
import type { OfferWithId } from "../schemas";

/** Sizes in stock without an Allegro offer, with "Ponów". A size that a publication works on has no button. */
export default function MissingSizeOffers({
  offer,
  sizesInPublication,
}: {
  offer: OfferWithId;
  sizesInPublication: string[];
}) {
  const sizes = sizesWithoutOffer(offer);
  if (sizes.length === 0) return null;

  return (
    <ul className="mt-2 space-y-1">
      {sizes.map((size) => (
        <li key={size} className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{size}:</span>
          {sizesInPublication.includes(`${offer.id}:${size}`) ? (
            <Link
              href="/admin-panel/background-actions"
              className="text-sm underline underline-offset-4"
            >
              Oferta w akcji „Wystawianie”
            </Link>
          ) : (
            <RetryOffer offerId={offer.id} size={size} />
          )}
        </li>
      ))}
    </ul>
  );
}

function RetryOffer({ offerId, size }: { offerId: string; size: string }) {
  const [isPending, setIsPending] = useState(false);
  const run = useRunAction();
  const { showToast } = useToast();

  const retry = async () => {
    if (isPending) return;
    setIsPending(true);
    const result = await run(retrySizeOfferAction({ offerId, size }));
    setIsPending(false);
    if (!result) return;
    const { warnings } = result.data;
    if (warnings.length > 0) showToast(warnings.join("; "), "error", 20_000);
    else showToast(`Rozmiar ${size} ma ofertę na Allegro`, "success");
  };

  return (
    <>
      <Badge variant="outline" className="border-destructive text-destructive">
        Brak oferty Allegro
      </Badge>
      {/* `aria-disabled` and not `disabled`: the focus stays on the button. */}
      <Button
        size="sm"
        variant="outline"
        onClick={retry}
        aria-disabled={isPending}
        aria-label={`Ponów ofertę rozmiaru ${size}`}
      >
        {isPending ? (
          <Loader2Icon className="animate-spin" />
        ) : (
          <RefreshCwIcon />
        )}
        {isPending ? "Tworzę ofertę…" : "Ponów"}
      </Button>
    </>
  );
}
