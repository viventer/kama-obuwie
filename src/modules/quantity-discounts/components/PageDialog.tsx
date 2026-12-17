import { useRef, useState } from "react";
import { buttonVariants } from "@/components/admin/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { CategoryPlan } from "@/modules/quantity-discounts/plan";
import type { QuantityDiscountsTable } from "@/modules/quantity-discounts/schemas";
import type { CategoryRow } from "./CategoryTable";
import {
  alreadyFits,
  discountOnOffers,
  discounts,
  offers,
  sentOffers,
} from "./texts";

/** What a window shows, fixed at the moment of opening: the table may change while it is open. */
export type DialogContent =
  | { type: "run"; changes: QuantityDiscountsTable["changes"] }
  | { type: "take"; row: CategoryRow }
  | { type: "takeAll"; rows: CategoryRow[] }
  | { type: "skipped"; skipped: CategoryPlan["skipped"] };

/**
 * The state of the one window of the page. It has no trigger element, so it remembers where the focus was; `fallbackId`
 * takes it when that element is gone.
 */
export function usePageDialog() {
  const [content, setContent] = useState<DialogContent | null>(null);
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const fallback = useRef("");

  return {
    content,
    open,
    show(next: DialogContent, fallbackId: string) {
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      fallback.current = fallbackId;
      setContent(next);
      setOpen(true);
    },
    close: () => setOpen(false),
    restoreFocus(event: Event) {
      event.preventDefault();
      const target = opener.current?.isConnected
        ? opener.current
        : document.getElementById(fallback.current);
      target?.focus();
    },
  };
}

function describe(
  content: DialogContent,
  percentage: number,
): { title: string; body: React.ReactNode; action: string | null } {
  switch (content.type) {
    case "run": {
      const { create, rebuild, remove, unchanged } = content.changes;
      return {
        title: "Uruchomić teraz?",
        action: "Uruchom",
        body: (
          <>
            <ul className="list-disc pl-5">
              {create > 0 && <li>utworzy {discounts(create)}</li>}
              {rebuild > 0 && <li>przebuduje {discounts(rebuild)}</li>}
              {remove > 0 && <li>usunie {discounts(remove)}</li>}
            </ul>
            <p>
              Pozostałe kategorie ({unchanged}) zostaną bez zmian.
              {rebuild > 0 &&
                " Przebudowywany rabat znika na chwilę, zwykle poniżej sekundy."}
            </p>
          </>
        ),
      };
    }
    case "take": {
      const { name, plan } = content.row;
      const many = plan.manual.length > 1;
      return {
        title: many ? "Przejąć rabaty tej kategorii?" : "Przejąć ten rabat?",
        action: "Przejmij",
        body: (
          <>
            <p>
              <b className="font-medium text-foreground">{name}</b>, teraz{" "}
              {plan.manual.map(discountOnOffers).join(" oraz ")}.
            </p>
            {alreadyFits(plan, percentage) ? (
              <p>
                Ten rabat już się zgadza, więc zostanie bez zmian. Od teraz
                będzie nim zarządzał automat.
              </p>
            ) : (
              <p>
                Następny przebieg usunie {many ? "te rabaty" : "ten rabat"} i
                założy −{percentage}% na {offers(sentOffers(plan))}, czyli
                wszystkie aktywne w kategorii. Do tego czasu nic się nie zmieni.
              </p>
            )}
          </>
        ),
      };
    }
    case "takeAll":
      return {
        title: `Przejąć rabaty ${content.rows.length} kategorii?`,
        action: "Przejmij",
        body: (
          <>
            <p>
              Następny przebieg zastąpi je rabatem −{percentage}% na wszystkie
              aktywne oferty kategorii. Do tego czasu nic się nie zmieni.
              {content.rows.some(({ plan }) => alreadyFits(plan, percentage)) &&
                " Rabaty, które już się zgadzają, zostaną bez zmian."}
            </p>
            <ul className="max-h-64 list-disc overflow-y-auto pl-5">
              {content.rows.map(({ name, plan }) => (
                <li key={plan.categoryId}>
                  {name}, teraz{" "}
                  {plan.manual
                    .map((discount) => `−${discount.percentage}%`)
                    .join(" i ")}
                </li>
              ))}
            </ul>
          </>
        ),
      };
    case "skipped": {
      const reasons = [...new Set(content.skipped.map(({ reason }) => reason))];
      return {
        title: "Oferty pominięte",
        action: null,
        body: (
          <>
            <p>
              Allegro nie przyjęło ich do rabatu. Spróbujemy ponownie przy
              następnej przebudowie kategorii.
            </p>
            <ul className="max-h-64 list-disc overflow-y-auto pl-5">
              {content.skipped.map(({ offerId, name, reason }) => (
                <li key={offerId}>
                  {name} ({offerId})
                  {reasons.length > 1 && (
                    <span className="block">{reason}</span>
                  )}
                </li>
              ))}
            </ul>
            {reasons.length === 1 && <p>{reasons[0]}</p>}
          </>
        ),
      };
    }
  }
}

export default function PageDialog({
  dialog,
  percentage,
  onConfirm,
}: {
  dialog: ReturnType<typeof usePageDialog>;
  percentage: number;
  onConfirm: (content: DialogContent) => void;
}) {
  const { content } = dialog;
  if (!content) return null;
  const { title, body, action } = describe(content, percentage);

  return (
    <AlertDialog
      open={dialog.open}
      onOpenChange={(open) => {
        if (!open) dialog.close();
      }}
    >
      <AlertDialogContent onCloseAutoFocus={dialog.restoreFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-3 text-left">{body}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={buttonVariants({ variant: "outline" })}>
            {action ? "Anuluj" : "Zamknij"}
          </AlertDialogCancel>
          {action && (
            <AlertDialogAction
              className={buttonVariants({ variant: "important" })}
              onClick={() => onConfirm(content)}
            >
              {action}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
