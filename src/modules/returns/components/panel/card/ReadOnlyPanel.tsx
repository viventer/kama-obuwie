import type { ReactNode } from "react";
import {
  asksAboutParcel,
  REJECTION_REASON_LABELS,
  type ReturnCard,
} from "@/modules/returns/schemas";
import { Body, Foot, Notice } from "./parts";
import { History, Parcels, ReportedItems, Track } from "./Summary";

/** A rejected return, or one that nothing can be done with: what happened, and the history. */
export default function ReadOnlyPanel({
  card,
  now,
  closing,
}: {
  card: ReturnCard;
  now: Date;
  closing: (primary: boolean) => ReactNode;
}) {
  const { rejection, status } = card.return;
  return (
    <>
      <Body>
        {rejection ? (
          <>
            <Notice kind="error">
              <b className="font-medium">Zwrot odrzucony.</b> Klient dostał
              e-mail
              {asksAboutParcel(rejection.reason)
                ? " z pytaniem, co zrobić z paczką"
                : ""}
              . Pieniądze i stan magazynowy bez zmian.
            </Notice>
            <p>
              <span className="text-muted-foreground">Powód:</span>{" "}
              {REJECTION_REASON_LABELS[rejection.reason]}. {rejection.message}
            </p>
          </>
        ) : (
          status === "EXPIRED" && (
            <Notice kind="info">
              <b className="font-medium">Kod wygasł.</b> Nic już tu nie czeka.
            </Notice>
          )
        )}
        <Track card={card} />
        <Parcels card={card} now={now} />
        <ReportedItems card={card} />
        <History card={card} />
      </Body>
      <Foot>{closing(true)}</Foot>
    </>
  );
}
