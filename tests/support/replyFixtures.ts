import type {
  ReplyTemplateWithId,
  ThreadAnswer,
  ThreadTab,
} from "@/modules/customer-service/schemas";
import type { ReplyData } from "@/modules/customer-service/server/reply-fields";
import { replyInputOf } from "@/modules/customer-service/server/reply-input";
import { SEED_TEMPLATES } from "@/modules/customer-service/server/reply-texts";
import type { ThreadMessage } from "@/modules/customer-service/types";

/** Made-up data: no buyer, order or conversation of the shop is in the repository. */

/** The seed templates (spec §8) as the page reads them. */
export const TEMPLATES: ReplyTemplateWithId[] = SEED_TEMPLATES.map(
  ({ variants, ...template }) => ({
    ...template,
    variants: variants.map((variant) => ({
      ...variant,
      updatedBy: "u1",
      updatedAt: "2026-12-01T10:00:00.000Z",
    })),
    updatedBy: "u1",
    updatedAt: "2026-12-01T10:00:00.000Z",
  }),
);

export const template = (id: string): ReplyTemplateWithId => {
  const found = TEMPLATES.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`no template ${id}`);
  return found;
};

export const DATA: ReplyData = {
  model: "Botki Torven ocieplane",
  sizes: [
    { size: "38", stock: 4, insoleCm: 24.5 },
    { size: "39", stock: 0, insoleCm: 25.2 },
    { size: "40", stock: 2, insoleCm: 25.8 },
  ],
  items: [
    { size: "38", price: 18999 },
    { size: "39", price: 18999 },
  ],
  total: 37998,
  refunds: [],
  refundState: "NONE",
  trackingNumber: "620000000000000001",
  claim: null,
};

export const withRefund = (
  refunds: NonNullable<ReplyData["refunds"]>,
  refundState: "PARTIAL" | "FULL",
): ReplyData => ({ ...DATA, refunds, refundState });

export const message = (
  from: ThreadMessage["from"],
  text: string,
  n = 1,
): ThreadMessage => ({
  id: `m${n}`,
  from,
  at: `2026-12-10T0${n}:00:00.000Z`,
  text,
  attachments: [],
});

export const BUYER_MESSAGE = "Dzień dobry, brak zwrotu za buty.";

export function inputOf(
  overrides: {
    tab?: ThreadTab;
    data?: ReplyData;
    messages?: ThreadMessage[];
    buyerFirstName?: string | null;
    templates?: ReplyTemplateWithId[];
    chosen?: { templateId: string; variantId: string } | null;
    answers?: ThreadAnswer[];
    currentText?: string | null;
    topic?: string | null;
  } = {},
) {
  return replyInputOf({
    tab: overrides.tab ?? "DISPUTES",
    topic: overrides.topic ?? "Brak zwrotu",
    messages: overrides.messages ?? [message("BUYER", BUYER_MESSAGE)],
    buyerFirstName: overrides.buyerFirstName ?? null,
    data: overrides.data ?? DATA,
    templates: overrides.templates ?? TEMPLATES,
    chosen: overrides.chosen ?? null,
    answers: overrides.answers ?? [],
    currentText: overrides.currentText ?? null,
  });
}
