import Image from "next/image";
import { cn } from "@/lib/utils";
import type { CustomerReportedItem } from "@/modules/returns/schemas";
import { MailLink } from "./Contact";
import { formatDay } from "./format";

/** A shoe on a white square, like in the cart. */
export function Thumb({ src, className }: { src: string; className?: string }) {
  return (
    <span
      className={cn(
        "relative block size-16 shrink-0 overflow-hidden rounded-xs bg-white",
        className,
      )}
    >
      <Image src={src} alt="" fill sizes="64px" className="object-contain" />
    </span>
  );
}

/** "rozmiar 38" and, for more pairs, "2 pary". */
export const sizeLabel = (size: string | null): string =>
  size ? `rozmiar ${size}` : "";

/**
 * What already happened to shoes that were reported. They cannot be reported again on the page, so every text tells
 * where to write.
 */
export function reportedText({
  state,
  date,
  codeExpiresAt,
}: Pick<CustomerReportedItem, "state" | "date" | "codeExpiresAt">): {
  text: string;
  ask: string | null;
} {
  const day = formatDay(date);
  const until = codeExpiresAt ? formatDay(codeExpiresAt) : null;
  switch (state) {
    case "CODE":
      return {
        text: `Zwrot zgłoszony ${day}.${until ? ` Kod ważny do ${until}.` : ""}`,
        ask: null,
      };
    case "NO_CODE":
      return {
        text: `Zwrot zgłoszony ${day}. Kod nadania przyjdzie e-mailem.`,
        ask: null,
      };
    case "EXPIRED":
      return {
        text: `Kod nadania był ważny${until ? ` do ${until}` : ""}.`,
        ask: "Chcesz nadal zwrócić te buty?",
      };
    case "IN_PROGRESS":
      return {
        text: `Zwrot zgłoszony ${day}. Zajmujemy się nim, a gdy skończymy, wyślemy Ci e-mail.`,
        ask: "Masz pytanie?",
      };
    case "REFUNDED":
      return {
        text: `Zwrócone. Pieniądze oddaliśmy ${day}.`,
        ask: "Masz pytanie?",
      };
    case "REJECTED":
      return {
        text: `Zwrot odrzucony ${day}. Powód wysłaliśmy e-mailem.`,
        ask: "Masz pytanie?",
      };
  }
}

/** The sentence about one report, with the e-mail where the customer can write about it. */
export function ReportedText({
  entry,
  pairsLabel,
}: {
  entry: Pick<CustomerReportedItem, "state" | "date" | "codeExpiresAt">;
  /** E.g. "1 para", for a line that has pairs left to report as well. */
  pairsLabel?: string;
}) {
  const { text, ask } = reportedText(entry);
  return (
    <>
      {pairsLabel ? `${pairsLabel}: ` : ""}
      {text}
      {ask && (
        <>
          {" "}
          {ask} Napisz: <MailLink />
        </>
      )}
    </>
  );
}
