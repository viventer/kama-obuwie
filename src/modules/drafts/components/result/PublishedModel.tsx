import { CircleCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/admin/ui/button";
import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";
import { colorsText, offersText } from "../stages/publish/offerPlan";
import ResultHeading from "./ResultHeading";

/** "Model wystawiony", from the action alone: the draft goes right after the last offer. */
export default function PublishedModel({
  action,
  items,
  children,
}: {
  action: ActionSummary;
  items: ActionItem[];
  children: ReactNode;
}) {
  const merchant = items.filter(({ key }) => key.endsWith(":gmc"));
  const colors = new Set(items.map(({ group }) => group)).size;
  return (
    <ResultHeading
      icon={<CircleCheck aria-hidden className="size-6 text-success" />}
      title="Model wystawiony"
      text={`${offersText(action.total - merchant.length)} na Allegro, ${colorsText(colors)} w sklepie${merchant.length > 0 ? " i w Merchant Center" : ""}. Model zniknął z wersji roboczych.`}
    >
      <Button asChild variant="outline">
        <Link href="/admin-panel/offers">Zobacz oferty</Link>
      </Button>
      {children}
    </ResultHeading>
  );
}
