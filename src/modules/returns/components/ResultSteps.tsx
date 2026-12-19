import {
  Ban,
  Check,
  CircleAlert,
  Clock,
  type LucideIcon,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { StepState } from "../result-steps";

const ICONS: Record<
  StepState,
  { Icon: LucideIcon; label: string; className: string }
> = {
  OK: { Icon: Check, label: "Gotowe", className: "text-success" },
  WAITING: {
    Icon: Clock,
    label: "Czeka",
    className: "text-muted-foreground",
  },
  FAILED: {
    Icon: CircleAlert,
    label: "Nie udało się",
    className: "text-destructive",
  },
  CHECK: {
    Icon: TriangleAlert,
    label: "Sprawdź ręcznie",
    className: "text-destructive",
  },
  SKIPPED: {
    Icon: Ban,
    label: "Pominięte",
    className: "text-muted-foreground",
  },
};

export type ResultStep = {
  key: string;
  state: StepState;
  text: ReactNode;
  /** "Ponów", "Pobierz" or "Sprawdzone". */
  action?: ReactNode;
};

/** What happened after an approval, always the same steps in the same order. */
export default function ResultSteps({ steps }: { steps: ResultStep[] }) {
  return (
    <ul className="divide-y rounded-xs border text-sm">
      {steps.map(({ key, state, text, action }) => {
        const { Icon, label, className } = ICONS[state];
        return (
          <li
            key={key}
            className="flex min-h-13 items-center gap-3 px-3 py-1.5"
          >
            <Icon
              role="img"
              aria-label={label}
              className={cn("size-5 shrink-0", className)}
            />
            <span
              className={cn(
                "grow",
                state === "WAITING" && "text-muted-foreground",
              )}
            >
              {text}
            </span>
            {action}
          </li>
        );
      })}
    </ul>
  );
}
