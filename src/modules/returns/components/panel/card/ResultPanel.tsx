import { Download, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  checkRefundAction,
  confirmStockCheckedAction,
  retryRefundAction,
  retryStepAction,
  settleRefundAction,
} from "@/modules/returns/actions";
import ResultSteps, {
  type ResultStep,
} from "@/modules/returns/components/ResultSteps";
import type { ReturnCard } from "@/modules/returns/schemas";
import type { CardView } from "./card-view";
import { moneyLabel, pairsLabel } from "./format";
import { Body, Busy, Foot, linkButtonClass, Notice } from "./parts";
import { History, Parcels, ReportedItems, Track } from "./Summary";
import type { CardActions } from "./useCardActions";

/** What came out of an approval, step by step, and the way out when P24 did not answer or refused. */
export default function ResultPanel({
  card,
  view,
  actions,
  now,
  closing,
}: {
  card: ReturnCard;
  view: CardView;
  actions: CardActions;
  now: Date;
  /** "Zamknij" or "Następny do zrobienia". It is the main button only when nothing else is left to do here. */
  closing: (primary: boolean) => ReactNode;
}) {
  const [manual, setManual] = useState(false);
  const { perform, pending, openDocument } = actions;
  const disabled = pending !== null;
  const { return: storeReturn } = card;
  const { refund, status, problem } = storeReturn;
  const { steps, recovery } = view;
  if (!refund || !steps) return null;
  const returnId = storeReturn.id;
  const amount = moneyLabel(refund.amount);
  const cod = refund.method === "TRANSFER";

  const money = (() => {
    if (steps.money === "OK") {
      return cod ? `Przelew zrobiony: ${amount}` : `Wpłata zwrócona: ${amount}`;
    }
    if (steps.money === "WAITING") {
      return `Wpłata ${amount}: czekamy na Przelewy24`;
    }
    return problem === "REFUND_UNKNOWN"
      ? `Wpłata ${amount}: brak odpowiedzi Przelewy24`
      : `Wpłata ${amount}: niezwrócona`;
  })();

  const pairs = (lines: typeof refund.lines) =>
    lines.reduce((sum, { restock }) => sum + restock, 0);
  const notRestored = refund.lines.filter(
    ({ restock, lineItemId }) =>
      restock > 0 && !storeReturn.stockRestoredLineIds?.includes(lineItemId),
  );
  const stock = (() => {
    switch (steps.stock) {
      case "SKIPPED":
        return "Stan magazynowy bez zmian";
      case "OK":
        return `Wróciło na stan: ${pairsLabel(pairs(refund.lines))}`;
      case "WAITING":
        return `Wróci na stan: ${pairsLabel(pairs(refund.lines))}`;
      case "FAILED":
        return `Nie wróciło na stan: ${pairsLabel(
          pairs(
            refund.lines.filter(({ lineItemId }) =>
              storeReturn.stockFailedLineIds?.includes(lineItemId),
            ),
          ),
        )}`;
      case "CHECK": {
        const lines = card.lines.filter((line) =>
          notRestored.some(({ lineItemId }) => lineItemId === line.lineItemId),
        );
        return (
          <>
            <b className="font-medium">Nie wiemy, czy buty wróciły na stan.</b>{" "}
            Sprawdź stan w ofercie, popraw go ręcznie i kliknij „Sprawdzone”:{" "}
            {lines.map(({ lineItemId, offerId, name, size }, index) => {
              const label = `${name}${size ? ` ${size}` : ""}`;
              return (
                <Fragment key={lineItemId}>
                  {index > 0 && ", "}
                  {offerId ? (
                    <Link
                      href={`/admin-panel/offers/${offerId}`}
                      className="underline"
                    >
                      {label}
                    </Link>
                  ) : (
                    label
                  )}
                </Fragment>
              );
            })}
          </>
        );
      }
    }
  })();

  const retry = (step: "STOCK" | "DOCUMENT" | "EMAIL") => (
    <Button
      disabled={disabled}
      onClick={() =>
        perform(`retry-${step}`, () => retryStepAction({ returnId, step }))
      }
    >
      <Busy
        busy={pending === `retry-${step}`}
        label={
          <>
            <RefreshCw aria-hidden />
            Ponów
          </>
        }
        text="Ponawiamy…"
      />
    </Button>
  );

  const rows: ResultStep[] = [
    { key: "money", state: steps.money, text: money },
    {
      key: "stock",
      state: steps.stock,
      text: stock,
      action:
        steps.stock === "FAILED" ? (
          retry("STOCK")
        ) : steps.stock === "CHECK" ? (
          <Button
            disabled={disabled}
            onClick={() =>
              perform("stock-checked", () =>
                confirmStockCheckedAction({ returnId }),
              )
            }
          >
            <Busy
              busy={pending === "stock-checked"}
              label="Sprawdzone"
              text="Zapisujemy…"
            />
          </Button>
        ) : undefined,
    },
    {
      key: "document",
      state: steps.document,
      text: "Dokument zwrotu",
      action:
        steps.document === "FAILED" ? (
          retry("DOCUMENT")
        ) : steps.document === "OK" ? (
          <Button disabled={disabled} onClick={openDocument}>
            <Download aria-hidden />
            Pobierz
          </Button>
        ) : undefined,
    },
    {
      key: "email",
      state: steps.email,
      text: "E-mail do klienta",
      action: steps.email === "FAILED" ? retry("EMAIL") : undefined,
    },
  ];

  const lastAttempt = refund.attempts.at(-1)?.result;
  const stepsBroken = Object.values(steps).some(
    (state) => state === "FAILED" || state === "CHECK",
  );

  const check = () => perform("check", () => checkRefundAction({ returnId }));
  const settle = (refunded: boolean) =>
    perform(refunded ? "settle-yes" : "settle-no", () =>
      settleRefundAction({ returnId, refunded }),
    );

  return (
    <>
      <Body>
        {status === "REFUND_PENDING" && (
          <Notice kind="info">
            <b className="font-medium">Zwrot zlecony w Przelewy24.</b> Czekamy
            na potwierdzenie. Możesz zamknąć okno, reszta zrobi się sama.
          </Notice>
        )}
        {status === "DONE" &&
          (stepsBroken ? (
            <Notice kind="warn">
              <b className="font-medium">
                Wpłata jest zwrócona, ale nie wszystko się udało.
              </b>{" "}
              Ponów tylko brakujący krok, pieniądze nie pójdą drugi raz.
            </Notice>
          ) : (
            <Notice kind="ok">
              <b className="font-medium">Gotowe.</b>{" "}
              {cod
                ? "Przelew oznaczony jako zrobiony."
                : "Przelewy24 potwierdziło zwrot."}
            </Notice>
          ))}
        {problem === "REFUND_UNKNOWN" && (
          <Notice kind="error">
            <b className="font-medium">Przelewy24 nie odpowiedziało.</b> Nie
            wiemy, czy klient dostał {amount}. Nie zwracaj tej wpłaty drugi raz,
            najpierw sprawdź.
          </Notice>
        )}
        {problem === "REFUND_REFUSED" && (
          <Notice kind="error">
            <b className="font-medium">
              {lastAttempt === "UNCONFIRMED"
                ? "Nie widać tego zwrotu w Przelewy24."
                : "Przelewy24 nie przyjęło tego zwrotu."}
            </b>{" "}
            Według naszych danych pieniądze nie wyszły.
            {refund.refusal && ` Powód: ${refund.refusal}`} Zanim spróbujesz
            ponownie, sprawdź w panelu Przelewy24, czy zwrot się nie wykonał.
            Jeśli tam jest, kliknij „Wpłata zwrócona”.
          </Notice>
        )}
        <Track card={card} />
        <ResultSteps steps={rows} />
        <Parcels card={card} now={now} />
        <ReportedItems card={card} />
        <History card={card} />
      </Body>
      <Foot>
        {recovery.check && problem === "REFUND_UNKNOWN" && (
          <Button
            variant="important"
            className="h-11 text-base"
            disabled={disabled}
            onClick={check}
          >
            <Busy
              busy={pending === "check"}
              label="Sprawdź w Przelewy24"
              text="Sprawdzamy…"
            />
          </Button>
        )}
        {recovery.retry && (
          <>
            <Button
              variant="important"
              className="h-11 text-base"
              disabled={disabled}
              onClick={() =>
                perform("retry-refund", () => retryRefundAction({ returnId }))
              }
            >
              <Busy
                busy={pending === "retry-refund"}
                label={`Spróbuj ponownie: zwróć ${amount}`}
                text="Zlecamy zwrot…"
              />
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              Najpierw sprawdzimy w Przelewy24, czy poprzednia próba nie
              przeszła. Stan magazynowy zostaje bez zmian.
            </p>
          </>
        )}
        {recovery.check && problem !== "REFUND_UNKNOWN" && (
          <Button variant="outline" disabled={disabled} onClick={check}>
            <Busy
              busy={pending === "check"}
              label="Sprawdź w Przelewy24"
              text="Sprawdzamy…"
            />
          </Button>
        )}
        {recovery.settleDone &&
          (manual ? (
            <div className="flex flex-col gap-2">
              <h3 className="font-medium">Sprawdzam ręcznie w Przelewy24</h3>
              <p className="text-sm">
                Otwórz panel Przelewy24, znajdź zamówienie{" "}
                {storeReturn.orderNumber} i zaznacz, co widzisz:
              </p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={disabled} onClick={() => settle(true)}>
                  <Busy
                    busy={pending === "settle-yes"}
                    label="Wpłata zwrócona"
                    text="Zapisujemy…"
                  />
                </Button>
                {recovery.settleNotDone && (
                  <Button disabled={disabled} onClick={() => settle(false)}>
                    <Busy
                      busy={pending === "settle-no"}
                      label="Wpłaty nie zwrócono"
                      text="Zapisujemy…"
                    />
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <p className="text-center text-sm">
              <button
                type="button"
                className={linkButtonClass}
                disabled={disabled}
                onClick={() => setManual(true)}
              >
                {problem === "REFUND_REFUSED"
                  ? "Zwrot jednak przeszedł? Sprawdzam ręcznie w panelu Przelewy24"
                  : "Sprawdzam ręcznie w panelu Przelewy24"}
              </button>
            </p>
          ))}
        {closing(
          !recovery.retry && !(recovery.check && problem === "REFUND_UNKNOWN"),
        )}
      </Foot>
    </>
  );
}
