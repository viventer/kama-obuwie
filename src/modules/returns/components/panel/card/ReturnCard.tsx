"use client";

import type { ReturnCard as ReturnCardData } from "@/modules/returns/schemas";

/**
 * F8 P2. The sheet over the list. The page renders it for `?return=<id>`; closing goes to the same address without it.
 * `nextId` is the next store return in "Do zrobienia", for "Następny do zrobienia". `card` is null when the return does
 * not exist.
 */
export default function ReturnCard(_props: {
  card: ReturnCardData | null;
  nextId: string | null;
}) {
  return null;
}
