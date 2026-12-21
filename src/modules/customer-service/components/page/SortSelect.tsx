"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/admin/ui/select";
import type { ClaimSort } from "@/modules/customer-service/schemas";

const LABELS: Record<ClaimSort, string> = {
  filed: "Data złożenia, od najnowszych",
  due: "Najbliższy termin",
};

/** The order of the claims. The only control of the queue that needs the browser: it changes the address. */
export default function SortSelect({
  value,
  hrefs,
}: {
  value: ClaimSort;
  hrefs: Record<ClaimSort, string>;
}) {
  const router = useRouter();
  return (
    <Select
      value={value}
      onValueChange={(next) => router.push(hrefs[next as ClaimSort])}
    >
      <SelectTrigger aria-label="Kolejność" className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(LABELS) as ClaimSort[]).map((sort) => (
          <SelectItem key={sort} value={sort}>
            {LABELS[sort]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
