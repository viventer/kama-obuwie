import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BG_BAD, BG_GOOD, BG_INFO } from "./styles";

const TONES = { info: BG_INFO, bad: BG_BAD, good: BG_GOOD } as const;

/** "pasek-info" of the mockup: an icon, the text and, on the right, what can be done about it. */
export function Notice({
  tone,
  icon,
  actions,
  role,
  className,
  children,
}: {
  tone: keyof typeof TONES;
  icon?: ReactNode;
  actions?: ReactNode;
  role?: "alert" | "status";
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={role}
      className={cn(
        "flex flex-wrap items-start gap-2.5 rounded-xs px-3 py-2 text-sm leading-5 [&_svg:not([class*='size-'])]:size-4",
        TONES[tone],
        className,
      )}
    >
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1 basis-60 space-y-0.5">{children}</div>
      {actions && <div className="ml-auto flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** The reason under a button that is off (mockup `.powod`). */
export function Reason({
  id,
  icon,
  className,
  children,
}: {
  id?: string;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      id={id}
      className={cn(
        "inline-flex items-start gap-1 text-xs leading-4 text-muted-foreground [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0",
        className,
      )}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}
