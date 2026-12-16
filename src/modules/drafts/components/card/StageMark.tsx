import {
  Check,
  CircleAlert,
  LoaderCircle,
  Lock,
  Send,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Mark } from "./summaries";

const RING = "rounded-full border-[1.5px]";

const LOOKS: Record<Mark, string> = {
  todo: `${RING} border-muted-foreground`,
  started: `${RING} border-muted-foreground bg-[linear-gradient(90deg,var(--muted-foreground)_50%,transparent_50%)]`,
  inherited: `${RING} border-dotted border-muted-foreground text-muted-foreground`,
  done: `${RING} border-success bg-success text-background`,
  ready: `${RING} border-brand bg-brand text-white`,
  check: "text-accent",
  error: "text-destructive",
  busy: "text-brand",
};

const ICONS = {
  inherited: Lock,
  done: Check,
  ready: Send,
  check: TriangleAlert,
  error: CircleAlert,
  busy: LoaderCircle,
};

/** The shape and colour of a stage. Decoration only: the place that shows it says the status in words. */
export default function StageMark({
  mark,
  className,
}: {
  mark: Mark;
  className?: string;
}) {
  const Icon = mark === "todo" || mark === "started" ? null : ICONS[mark];
  const isBare = mark === "check" || mark === "error" || mark === "busy";
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center",
        LOOKS[mark],
        className,
      )}
    >
      {Icon && (
        <Icon
          className={cn(
            isBare ? "size-4.5" : "size-3 stroke-[3]",
            mark === "busy" && "animate-spin",
          )}
        />
      )}
    </span>
  );
}
