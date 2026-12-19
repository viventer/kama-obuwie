import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { sendNewCodeAction } from "@/modules/returns/actions";
import type { ReturnCard } from "@/modules/returns/schemas";
import type { CardView } from "./card-view";
import DecidePanel from "./DecidePanel";
import { Body, Busy, Foot, linkButtonClass, Notice } from "./parts";
import { History, Parcels, ReportedItems, Track } from "./Summary";
import type { CardActions } from "./useCardActions";

/**
 * The code expired or InPost never gave one. A new code is the first thing offered. The parcel may have come all the
 * same (owner, 2026-12-19), so one more click opens the decisions, with "Mam tę paczkę u siebie" required.
 */
export default function NewCodePanel({
  card,
  view,
  actions,
  now,
}: {
  card: ReturnCard;
  view: CardView;
  actions: CardActions;
  now: Date;
}) {
  const [decide, setDecide] = useState(false);
  const { perform, pending } = actions;
  const { return: storeReturn } = card;
  const expired = storeReturn.status === "EXPIRED";

  if (decide) {
    return (
      <DecidePanel
        card={card}
        view={view}
        actions={actions}
        now={now}
        onBackToCode={() => setDecide(false)}
      />
    );
  }

  const create = () =>
    perform("code", () => sendNewCodeAction({ returnId: storeReturn.id }));

  return (
    <>
      <Body>
        {expired ? (
          <Notice kind="info">
            <b className="font-medium">Kod wygasł.</b> Klient nie nadał paczki.
            Gdy napisze, że nadal chce oddać buty, wyślij mu nowy kod.
          </Notice>
        ) : (
          <Notice kind="warn">
            <b className="font-medium">InPost nie wydał kodu.</b> Klient wie, że
            kod przyjdzie e-mailem. Utwórz kod, a wyślemy go od razu.
          </Notice>
        )}
        <Track card={card} />
        <Parcels card={card} now={now} />
        <ReportedItems card={card} />
        <History card={card} />
        {!expired && (
          <p className="text-sm text-muted-foreground">
            Jeśli pierwszy kod jednak powstał, sam wygaśnie. InPost liczy opłatę
            tylko za nadane paczki.
          </p>
        )}
      </Body>
      <Foot>
        <Button
          variant="important"
          className="h-11 text-base"
          disabled={pending !== null}
          onClick={create}
        >
          <Busy
            busy={pending === "code"}
            label={
              expired ? "Wyślij nowy kod" : "Utwórz kod i wyślij klientowi"
            }
            text="Tworzymy kod…"
          />
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Kod przyjdzie na {storeReturn.customer.email}.
        </p>
        <p className="text-center text-sm">
          Paczka jednak przyszła?{" "}
          <button
            type="button"
            className={linkButtonClass}
            disabled={pending !== null}
            onClick={() => setDecide(true)}
          >
            Zatwierdź albo odrzuć zwrot
          </button>
        </p>
      </Foot>
    </>
  );
}
