import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/admin/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatZloty } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { ReturnRow } from "@/modules/returns/schemas";
import {
  dayLabel,
  getActionLabel,
  PAYMENT_LABELS,
  SOURCE_LABELS,
} from "../panel/list/labels";
import AllegroReturnActions from "./AllegroReturnActions";
import ReturnItems from "./ReturnItems";
import ReturnStatus from "./ReturnStatus";

/** The address of the card of a store return, over the list. */
export const returnCardHref = (id: string) =>
  `/admin-panel/returns?return=${encodeURIComponent(id)}`;

const CELL = "whitespace-normal align-top py-2.5";

/** One table for both sources. A store row opens its card with the address; an Allegro row has its own buttons. */
export default function ReturnsTable({
  rows,
  now,
}: {
  rows: ReturnRow[];
  now: number;
}) {
  return (
    <div className="max-h-[62svh] overflow-auto rounded-xs border scrollbar">
      <Table containerClassName="overflow-visible">
        <TableHeader className="sticky top-0 z-5 bg-background shadow-[0_1px_0_var(--border)]">
          <TableRow>
            <TableHead className="pl-4">Zwrot</TableHead>
            <TableHead>Klient</TableHead>
            <TableHead>Produkty</TableHead>
            <TableHead>Wpłata</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>
              <span className="sr-only">Działania</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <ReturnTableRow
              key={`${row.source}-${row.id}`}
              row={row}
              now={now}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ReturnTableRow({ row, now }: { row: ReturnRow; now: number }) {
  const { customer } = row;
  const title = customer.name ?? customer.login ?? customer.email;
  const contact = customer.login ?? customer.email;
  return (
    // A store row is one link: the one of its last cell covers the whole row, so it is a single stop for the keyboard.
    <TableRow
      className={cn("relative", row.source === "SHOP" && "cursor-pointer")}
    >
      <TableCell className={cn(CELL, "pl-4")}>
        <div>
          <b>{row.number}</b>{" "}
          <span className="rounded-xs border px-1.5 text-xs">
            {SOURCE_LABELS[row.source]}
          </span>
        </div>
        <div className="mt-1 text-muted-foreground">
          zgłoszony {dayLabel(row.createdAt, now)}
        </div>
      </TableCell>
      <TableCell className={CELL}>
        <div className="font-medium">{title}</div>
        {contact !== title && (
          <div className="break-all text-muted-foreground">{contact}</div>
        )}
      </TableCell>
      <TableCell className={CELL}>
        <ReturnItems items={row.items} />
      </TableCell>
      <TableCell className={CELL}>
        <div className="font-medium">{formatZloty(row.amount / 100)}</div>
        <div className="text-muted-foreground">
          {PAYMENT_LABELS[row.payment]}
        </div>
      </TableCell>
      <TableCell className={CELL}>
        <ReturnStatus row={row} now={now} />
      </TableCell>
      <TableCell className={cn(CELL, "pr-4 text-right")}>
        {row.source === "ALLEGRO" ? (
          <AllegroReturnActions row={row} />
        ) : (
          <StoreReturnLink row={row} />
        )}
      </TableCell>
    </TableRow>
  );
}

function StoreReturnLink({ row }: { row: ReturnRow }) {
  const label = getActionLabel(row);
  return (
    <Link
      href={returnCardHref(row.id)}
      // The list keeps its place and filters; the card opens over it.
      scroll={false}
      aria-label={`${label ?? "Otwórz"}: zwrot ${row.number}`}
      className={cn(
        buttonVariants({
          variant: label ? "important" : "ghost",
          size: label ? "sm" : "icon-sm",
        }),
        "after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50",
      )}
    >
      {label ?? <ChevronRight aria-hidden />}
    </Link>
  );
}
