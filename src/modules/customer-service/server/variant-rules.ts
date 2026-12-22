import {
  type ClaimChoices,
  claimStageOf,
  type ReplyTemplateWithId,
  type ReplyVariant,
  type VariantRule,
  type VariantSource,
} from "../schemas";
import type { ThreadContext } from "./context";
import { type ReplyData, replyDataOf, variantFields } from "./reply-fields";

/** The rules that need the size read from the message of the buyer. */
const SIZE_RULES: readonly VariantRule[] = [
  "SIZE_IN_STOCK",
  "SIZE_OUT_OF_STOCK",
  "TARGET_SIZE_IN_STOCK",
  "TARGET_SIZE_OUT_OF_STOCK",
];

export type RuleVariant = Pick<
  ReplyVariant,
  "id" | "name" | "text" | "selection" | "rule"
>;

const stockOf = (data: ReplyData, size: string | null): number | null =>
  data.sizes.find((entry) => entry.size === size)?.stock ?? null;

/** Whether the data say that the rule fits. A rule that cannot be read from the data (`null`, no offer) never fits. */
export function ruleHolds(
  rule: VariantRule,
  data: ReplyData,
  size: string | null,
): boolean {
  const stock = size === null ? null : stockOf(data, size);
  switch (rule) {
    case "FULL_REFUND":
      return data.refundState === "FULL";
    case "NO_REFUND":
      return data.refundState === "NONE";
    case "PARTIAL_REFUND":
      return data.refundState === "PARTIAL";
    case "CANCELLED_ITEM_REFUNDED":
      return (
        data.refundState !== null &&
        (data.refunds ?? []).some(({ sizes }) => sizes.length > 0)
      );
    case "SIZE_IN_STOCK":
    case "TARGET_SIZE_IN_STOCK":
      return stock !== null && stock > 0;
    case "SIZE_OUT_OF_STOCK":
    case "TARGET_SIZE_OUT_OF_STOCK":
      return stock === 0;
  }
}

/**
 * The variants that the data allow. A variant of a rule counts only when it passes and every value its text needs is known,
 * so a text never reaches the model with a value that code could not give. HUMAN variants always count.
 */
export function variantsAllowed<V extends RuleVariant>(
  variants: V[],
  data: ReplyData,
  size: string | null,
): V[] {
  return variants.filter(
    (variant) =>
      variant.selection === "HUMAN" ||
      (variant.rule !== null &&
        ruleHolds(variant.rule, data, size) &&
        variantFields(variant, data, size).missing.length === 0),
  );
}

/**
 * The variants that the data allow (K4). `size` is the one read from the message; null leaves out the rules that need it.
 * Refunds only from `refundState` and `refunds[].sizes`. Variants with `selection: "HUMAN"` are always in the result.
 */
export function allowedVariants(
  template: ReplyTemplateWithId,
  context: ThreadContext,
  size: string | null,
): ReplyVariant[] {
  return variantsAllowed(template.variants, replyDataOf(context), size);
}

/** What a template means for one thread: who chooses its variant. */
export type TemplatePlan =
  /** One variant, chosen by the data. The model gets its text. */
  | { kind: "FIXED"; source: VariantSource; variant: RuleVariant }
  /** The size read from the message decides, and `variants` are those of the stock rules. */
  | { kind: "BY_SIZE"; variants: RuleVariant[] }
  /** A person chooses, and until they do there is no text (K20). */
  | { kind: "CHOICE"; options: { id: string; name: string }[] };

const toRuleVariant = ({
  id,
  name,
  text,
  selection,
  rule,
}: RuleVariant): RuleVariant => ({ id, name, text, selection, rule });

/**
 * Who chooses the variant of a template for this thread. The data choose only when they leave exactly one variant and it is
 * a DATA one. When the data cannot say (refunds unknown, a refunded size that cannot be read, no offer), the person chooses
 * from all variants: "null means the person chooses". A partial refund does not prove that a size was sold out, so a
 * refund rule passes only when the refunded size is known (`variantFields`).
 */
export function planOf(
  template: { variants: RuleVariant[] },
  data: ReplyData,
): TemplatePlan {
  const everyone = {
    kind: "CHOICE",
    options: template.variants.map(({ id, name }) => ({ id, name })),
  } as const;

  const bySize = template.variants.filter(
    (variant) =>
      variant.selection === "DATA" &&
      variant.rule !== null &&
      SIZE_RULES.includes(variant.rule),
  );
  if (bySize.length > 0) {
    // The sizes of the offer decide. Without an offer nothing can be proved, so a person chooses.
    const proved = data.sizes.some(
      ({ size }) => variantsAllowed(bySize, data, size).length === 1,
    );
    return proved
      ? { kind: "BY_SIZE", variants: bySize.map(toRuleVariant) }
      : everyone;
  }

  const allowed = variantsAllowed(template.variants, data, null);
  const [only] = allowed;
  if (allowed.length === 1 && only?.selection === "DATA")
    return { kind: "FIXED", source: "DATA", variant: toRuleVariant(only) };
  return allowed.length === 0
    ? everyone
    : {
        kind: "CHOICE",
        options: allowed.map(({ id, name }) => ({ id, name })),
      };
}

/**
 * The variant of template C or D for the choices in "Uznaj reklamację": `claim.stage` is `claimStageOf` the choices and
 * `claim.resolution` the chosen one, or null, which fits every solution. One that names the solution wins.
 */
export function claimVariant(
  template: ReplyTemplateWithId,
  choices: ClaimChoices,
): ReplyVariant | null {
  const stage = claimStageOf(choices);
  const fits = template.variants.filter(
    ({ claim }) =>
      claim !== null &&
      claim.stage === stage &&
      (claim.resolution === null || claim.resolution === choices.resolution),
  );
  return (
    fits.find(({ claim }) => claim?.resolution === choices.resolution) ??
    fits[0] ??
    null
  );
}
