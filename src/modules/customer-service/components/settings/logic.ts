/** Pure rules of "Szablony odpowiedzi" (spec §3.7, mockup D): statistics, the choices of a claim and the field button. */
import type {
  ClaimResolution,
  ClaimStage,
  ReplyVariant,
} from "@/modules/customer-service/schemas";
import { VARIANT_RULES } from "@/modules/customer-service/schemas";
import type {
  ReplyVariantView,
  VariantStatistics,
} from "@/modules/customer-service/types";

/**
 * A variant of template C or D has `claim`: which choices of "Uznaj reklamację" it belongs to. The view of the contract
 * does not carry it yet (see the report of P1), so the screen takes it when it comes and shows nothing when it does not.
 */
export type EditorVariant = ReplyVariantView & {
  claim?: ReplyVariant["claim"];
};

/** "18 z 20 bez zmian" with the share for the bar, or "jeszcze nic nie wysłano" before the first message. */
export function statisticsOf({ sent, unchanged }: VariantStatistics):
  | { sent: false }
  | {
      sent: true;
      text: string;
      /** 0 to 100 */
      share: number;
    } {
  if (!sent) return { sent: false };
  return {
    sent: true,
    text: `${unchanged} z ${sent} bez zmian`,
    share: (unchanged / sent) * 100,
  };
}

const RESOLUTION: Record<ClaimResolution, string> = {
  REFUND: "zwrot wpłaty",
  EXCHANGE: "wymiana",
  PARTIAL_REFUND: "częściowy zwrot",
};
const STAGE: Record<ClaimStage, string> = {
  NO_RETURN: "bez odsyłania butów",
  RETURN_REQUEST: "z prośbą o odesłanie",
  AFTER_RETURN: "po odesłaniu butów, tylko decyzja",
};

/** Which choices of the window "Uznaj reklamację" the variant belongs to. Null for a variant of a message or a discussion. */
export function claimChoicesLabel(
  claim: EditorVariant["claim"],
): string | null {
  if (!claim) return null;
  const resolution = claim.resolution
    ? RESOLUTION[claim.resolution]
    : "każde rozwiązanie";
  return `okno „Uznaj reklamację”: ${resolution}, ${STAGE[claim.stage]}`;
}

/** What "Kto wybiera" says: the rule of the data, the window of a claim or the person. */
export function selectionLabel(variant: EditorVariant): string {
  if (variant.selection === "DATA" && variant.rule)
    return `z danych: ${VARIANT_RULES[variant.rule]}`;
  return claimChoicesLabel(variant.claim) ?? "wybiera człowiek";
}

/** The text after a click on a field button, and where the cursor goes: right behind the field. */
export function insertField(
  text: string,
  selection: { start: number; end: number },
  field: string,
): { text: string; caret: number } {
  const inserted = `{${field}}`;
  return {
    text: text.slice(0, selection.start) + inserted + text.slice(selection.end),
    caret: selection.start + inserted.length,
  };
}
