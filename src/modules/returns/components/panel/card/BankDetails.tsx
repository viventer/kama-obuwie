import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { accountLabel, amountInput, moneyLabel } from "./format";
import { Notice } from "./parts";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          // No access to the clipboard: the value is on the screen, the employee can select it.
        }
      }}
      aria-label={`Kopiuj: ${label}`}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? "Skopiowano" : "Kopiuj"}
    </Button>
  );
}

/**
 * Cash on delivery: where to send the money. The account number is only shown here and copied by hand; it never goes to
 * a log or a message.
 */
export default function BankDetails({
  account,
  orderNumber,
  total,
}: {
  account: { number: string; owner: string } | undefined;
  orderNumber: string;
  /** The amount in grosze, null while it is not valid. */
  total: number | null;
}) {
  if (!account) {
    return (
      <Notice kind="warn">
        <b className="font-medium">Numeru konta już nie ma.</b> Usuwamy go po 30
        dniach. Napisz do klienta po numer, zanim zrobisz przelew.
      </Notice>
    );
  }
  const title = `Zwrot ${orderNumber}`;
  const rows = [
    {
      term: "Konto",
      shown: <span className="font-mono">{accountLabel(account.number)}</span>,
      copy: account.number,
    },
    { term: "Właściciel", shown: account.owner, copy: account.owner },
    {
      term: "Kwota",
      shown: <b className="font-medium">{total ? moneyLabel(total) : "–"}</b>,
      copy: total ? amountInput(total) : "",
    },
    { term: "Tytuł", shown: title, copy: title },
  ];
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">Zrób przelew w banku</h3>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xs border bg-background px-3 py-2">
        {rows.map(({ term, shown, copy }) => (
          <div key={term} className="contents">
            <dt className="text-sm text-muted-foreground">{term}</dt>
            <dd className="m-0 [overflow-wrap:anywhere]">{shown}</dd>
            {copy ? <CopyButton text={copy} label={term} /> : <span />}
          </div>
        ))}
      </dl>
    </div>
  );
}
