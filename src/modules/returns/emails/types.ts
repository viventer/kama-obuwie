import type { ReactNode } from "react";

/** What every e-mail about a return shows. Amounts in grosze. */
export type ReturnEmail = {
  to: string;
  orderNumber: string;
  cashOnDelivery: boolean;
  items: {
    name: string;
    size: string | null;
    thumbnail: string;
    quantity: number;
    /** Of the whole line. */
    value: number;
  }[];
};

/** `amounts`: what the customer will get or got, from `suggestRefund` or from `refund` of the return. */
export type Amounts = { products: number; delivery: number; total: number };
export type Code = { code: string; codeExpiresAt: string };
/** When we got the statement: the law asks for a confirmation with its date and time (spec §7). */
export type Statement = { submittedAt: string };

/** The data of each e-mail, by the name used in `index.tsx`. */
export type EmailProps = {
  link: { to: string; url: string };
  created: ReturnEmail & Amounts & Statement & Code;
  createdWithoutCode: ReturnEmail & Amounts & Statement;
  newCode: ReturnEmail & Amounts & Code;
  held: ReturnEmail & { text: string };
  rejected: ReturnEmail & { message: string; askAboutParcel: boolean };
  refunded: ReturnEmail & Amounts;
  refundedLower: ReturnEmail & Amounts & { changeReason: string };
};

export type EmailName = keyof EmailProps;

export type Version = "A" | "B" | "C";

/** One wording of one e-mail: everything the owner chooses between. */
export type Wording<P> = {
  subject: (email: P) => string;
  /** The line a mailbox shows next to the subject. */
  preview: string;
  heading: string;
  description: string;
  /** The body, one entry per section. The layout puts a line between them. */
  sections: (email: P) => ReactNode[];
};
