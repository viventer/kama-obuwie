import {
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import type { StoreReturnStatus } from "@/modules/returns/status";

/** The scrolling part of the card. */
export function Body({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 pt-4 pb-6">
      {children}
    </div>
  );
}

/** The part under the body that stays in view: the buttons. */
export function Foot({ children }: { children: ReactNode }) {
  return (
    <div className="flex max-h-[65svh] flex-col gap-2.5 overflow-y-auto border-t bg-card px-5 py-4">
      {children}
    </div>
  );
}

const NOTICES = {
  info: { Icon: Info, className: "" },
  ok: {
    Icon: CircleCheck,
    className: "border-l-success bg-success/15 [&>svg]:text-success",
  },
  warn: {
    Icon: TriangleAlert,
    className: "border-l-amber-500 bg-amber-500/15 [&>svg]:text-amber-500",
  },
  error: {
    Icon: CircleAlert,
    className:
      "border-l-destructive bg-destructive/15 [&>svg]:text-destructive",
  },
} as const;

/** A message in the body. An error is announced at once, the rest when the screen reader gets to it. */
export function Notice({
  kind,
  children,
}: {
  kind: keyof typeof NOTICES;
  children: ReactNode;
}) {
  const { Icon, className } = NOTICES[kind];
  return (
    <Alert
      role={kind === "error" ? "alert" : "status"}
      className={cn("items-start", className)}
    >
      <Icon aria-hidden className="mt-0.5" />
      <div className="grow">{children}</div>
    </Alert>
  );
}

/** The label of a button, or the text of the wait with a spinner while it works. */
export function Busy({
  busy,
  label,
  text,
}: {
  busy: boolean;
  label: ReactNode;
  text: string;
}) {
  return busy ? (
    <>
      <LoaderCircle className="animate-spin" aria-hidden />
      {text}
    </>
  ) : (
    label
  );
}

const PILL: Record<StoreReturnStatus, string> = {
  CREATED: "bg-secondary text-secondary-foreground",
  SENT: "bg-secondary text-secondary-foreground",
  DELIVERED: "bg-primary/20 text-foreground",
  REFUND_PENDING: "bg-secondary text-secondary-foreground",
  DONE: "bg-success/25 text-foreground",
  HELD: "bg-primary/20 text-foreground",
  REJECTED: "bg-destructive/20 text-foreground",
  EXPIRED: "bg-secondary text-secondary-foreground",
  NEEDS_CHECK: "bg-destructive/20 text-foreground",
};

export function StatusPill({
  status,
  label,
}: {
  status: StoreReturnStatus;
  label: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-xs px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        PILL[status],
      )}
    >
      {label}
    </span>
  );
}

/** A link-looking button inside a sentence. */
export const linkButtonClass =
  "cursor-pointer font-medium underline underline-offset-4 hover:no-underline disabled:pointer-events-none disabled:opacity-50";
