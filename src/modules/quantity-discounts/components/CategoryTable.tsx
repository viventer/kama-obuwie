import { CircleAlert, Info, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { CategoryPlan } from "@/modules/quantity-discounts/plan";
import type { QuantityDiscountsTable } from "@/modules/quantity-discounts/schemas";
import { ARIA_DISABLED } from "./SettingsBar";
import {
  blockedTexts,
  type CategoryName,
  countLabel,
  currentDiscount,
  nextRun,
  uncoveredCount,
} from "./texts";
import { useFocusFallback } from "./useFocusFallback";

export type CategoryRow = QuantityDiscountsTable["categories"][number];

const switchId = (categoryId: string): string => `automation-${categoryId}`;

const HEAD = "h-auto px-3 py-2 text-muted-foreground";
const CELL = "whitespace-normal p-3 align-top";

function NextIcon({ action }: { action: CategoryPlan["action"] }) {
  const className = "mt-0.5 size-4 shrink-0";
  switch (action.type) {
    case "create":
      return <Plus aria-hidden className={className} />;
    case "rebuild":
      return <RefreshCw aria-hidden className={className} />;
    case "remove":
      return <Trash2 aria-hidden className={className} />;
    case "error":
      return (
        <CircleAlert
          aria-hidden
          className={cn(className, "text-destructive")}
        />
      );
    case "none":
      return action.reason === "manual" ? (
        <Info aria-hidden className={className} />
      ) : null;
  }
}

function TakeButton({
  name,
  categoryId,
  busy,
  onClick,
}: {
  name: string;
  categoryId: string;
  busy: boolean;
  onClick: () => void;
}) {
  const ref = useFocusFallback(switchId(categoryId));
  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      size="sm"
      aria-label={`Przejmij rabat kategorii ${name}`}
      aria-disabled={busy}
      className={cn("-my-1.5 ml-auto", ARIA_DISABLED)}
      onClick={() => {
        if (!busy) onClick();
      }}
    >
      Przejmij
    </Button>
  );
}

export default function CategoryTable({
  categories,
  excluded,
  taking,
  recalculating,
  onToggle,
  onTake,
  onShowSkipped,
}: {
  categories: CategoryRow[];
  /** The switches clicked since the table was read. */
  excluded: (plan: CategoryPlan) => boolean;
  /** Categories whose "Przejmij" is not in the table yet. */
  taking: ReadonlySet<string>;
  recalculating: boolean;
  onToggle: (categoryId: string, excluded: boolean) => void;
  onTake: (row: CategoryRow) => void;
  onShowSkipped: (skipped: CategoryPlan["skipped"]) => void;
}) {
  const names = new Map(
    categories.map(({ name, plan }) => [plan.categoryId, name]),
  );
  const nameOf: CategoryName = (id) => names.get(id) ?? id;

  return (
    <Table aria-busy={recalculating}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead scope="col" className={HEAD}>
            Kategoria Allegro
          </TableHead>
          <TableHead scope="col" className={cn(HEAD, "w-40 text-right")}>
            Aktywne oferty
          </TableHead>
          <TableHead scope="col" className={cn(HEAD, "w-52")}>
            Rabat teraz
          </TableHead>
          <TableHead scope="col" className={HEAD}>
            Następny przebieg
          </TableHead>
          <TableHead scope="col" className={cn(HEAD, "w-24")}>
            Automat
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {categories.map((row) => {
          const { name, plan } = row;
          const off = excluded(plan);
          const current = currentDiscount(plan);
          const uncovered = uncoveredCount(plan);
          const { action } = plan;
          return (
            <TableRow key={plan.categoryId}>
              <TableCell className={cn(CELL, off && "text-muted-foreground")}>
                {name}
              </TableCell>
              <TableCell className={cn(CELL, "text-right tabular-nums")}>
                {plan.activeOfferIds.length}
                {uncovered > 0 && (
                  <span className="block text-muted-foreground">
                    {uncovered} bez rabatu
                  </span>
                )}
                {blockedTexts(plan, nameOf).map((text) => (
                  <span key={text} className="block text-muted-foreground">
                    {text}
                  </span>
                ))}
                {plan.skipped.length > 0 && (
                  <button
                    type="button"
                    className="ml-auto block cursor-pointer text-muted-foreground underline underline-offset-4"
                    onClick={() => onShowSkipped(plan.skipped)}
                  >
                    {countLabel(plan.skipped.length, [
                      "pominięta",
                      "pominięte",
                      "pominiętych",
                    ])}
                  </button>
                )}
              </TableCell>
              <TableCell className={CELL}>
                {current.lines.map((line, index) => (
                  <span key={index} className="block">
                    {line}
                  </span>
                ))}
                {current.note && (
                  <span className="block text-muted-foreground">
                    {current.note}
                  </span>
                )}
              </TableCell>
              <TableCell className={cn(CELL, recalculating && "opacity-60")}>
                <div
                  className={cn(
                    "flex items-start gap-2",
                    action.type === "none" && "text-muted-foreground",
                  )}
                >
                  <NextIcon action={action} />
                  <span>{nextRun(plan, nameOf)}</span>
                  {plan.canTakeOver && (
                    <TakeButton
                      name={name}
                      categoryId={plan.categoryId}
                      busy={taking.has(plan.categoryId)}
                      onClick={() => onTake(row)}
                    />
                  )}
                </div>
              </TableCell>
              <TableCell className={CELL}>
                <Switch
                  id={switchId(plan.categoryId)}
                  checked={!off}
                  onCheckedChange={(on) => onToggle(plan.categoryId, !on)}
                  aria-label={`Automat w kategorii ${name}`}
                />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
