import { companyData } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** The look of a link in the text of these pages: the same as `LinkText`, for the ones that are not routes. */
export const TEXT_LINK =
  "font-medium text-text underline decoration-1 decoration-brand underline-offset-3 transition-all duration-150 hover:decoration-transparent";

export function MailLink({ className }: { className?: string }) {
  return (
    <a
      href={`mailto:${companyData.email}`}
      className={cn(TEXT_LINK, "whitespace-nowrap", className)}
    >
      {companyData.email}
    </a>
  );
}

export function PhoneLink() {
  return (
    <a
      href={companyData.phoneHref}
      className={cn(TEXT_LINK, "whitespace-nowrap")}
    >
      {companyData.phone}
    </a>
  );
}

/** Where to turn: the e-mail first, the phone only as an extra (spec §3.7). */
export function ContactHelp({ lead }: { lead: string }) {
  return (
    <div className="space-y-1">
      <p>
        {lead} Napisz: <MailLink />
      </p>
      <p className="text-sm text-muted-foreground">
        Możesz też zadzwonić: <PhoneLink />
      </p>
    </div>
  );
}
