import { CircleAlertIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const TONES = {
  info: { icon: InfoIcon, className: "[&>svg]:text-brand" },
  warn: {
    icon: TriangleAlertIcon,
    className: "border-l-[#d9932b] [&>svg]:text-[#d9932b]",
  },
  error: { icon: CircleAlertIcon, className: "" },
} as const;

/**
 * A message inside the page: the title, the text and, when the customer can do something about it, one action. An error
 * is announced at once (`role="alert"`), the rest politely.
 */
export function Notice({
  tone,
  title,
  children,
  action,
  className,
  ...props
}: {
  tone: keyof typeof TONES;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
} & Omit<ComponentProps<typeof Alert>, "title">) {
  const { icon: Icon, className: toneClassName } = TONES[tone];
  return (
    <Alert
      variant={tone === "error" ? "destructive" : "default"}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "items-start text-[0.9375rem] leading-snug",
        toneClassName,
        className,
      )}
      {...props}
    >
      <Icon aria-hidden className="mt-0.5" />
      <div className="grow space-y-1">
        <p className="font-medium">{title}</p>
        {children}
        {action && <div className="pt-2">{action}</div>}
      </div>
    </Alert>
  );
}
