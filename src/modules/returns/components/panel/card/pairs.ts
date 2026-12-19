import type { ReturnCard, ReturnedLine } from "@/modules/returns/schemas";

type Line = ReturnCard["lines"][number];

/** One pair of shoes of the order that can still come back. The mockup lists pairs, the operations count them. */
export type Pair = {
  key: string;
  line: Line;
  /** The customer reported this pair. */
  declared: boolean;
  /** The employee says it came in the parcel. */
  arrived: boolean;
  /** Goes back on our stock. Turned off for damaged shoes; it does not change the amount. */
  restock: boolean;
};

/** A pair that an earlier return of the order already paid back. Shown, never chosen. */
export type PaidPair = { key: string; line: Line; refundedAt: string | null };

/**
 * The pairs of the order. The reported ones start as "came", the rest as "did not". A line has `ordered - refunded`
 * pairs left; the reported ones are the first of them.
 */
export function buildPairs(lines: Line[]): { open: Pair[]; paid: PaidPair[] } {
  const open: Pair[] = [];
  const paid: PaidPair[] = [];
  for (const line of lines) {
    const left = Math.max(0, line.ordered - line.refunded);
    for (let index = 0; index < line.ordered; index++) {
      const key = `${line.lineItemId}:${index}`;
      if (index < line.refunded) {
        paid.push({ key, line, refundedAt: line.refundedAt });
        continue;
      }
      const declared = index - line.refunded < Math.min(line.declared, left);
      open.push({ key, line, declared, arrived: declared, restock: true });
    }
  }
  return { open, paid };
}

/** What `approveReturn` takes: pairs per line, and how many of them go back on stock. */
export function toReturnedLines(pairs: Pair[]): ReturnedLine[] {
  const lines = new Map<string, ReturnedLine>();
  for (const { line, arrived, restock } of pairs) {
    if (!arrived) continue;
    const entry = lines.get(line.lineItemId) ?? {
      lineItemId: line.lineItemId,
      quantity: 0,
      restock: 0,
    };
    entry.quantity += 1;
    if (restock) entry.restock += 1;
    lines.set(line.lineItemId, entry);
  }
  return [...lines.values()];
}
