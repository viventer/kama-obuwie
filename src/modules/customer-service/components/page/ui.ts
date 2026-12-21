import type { ClaimChoices } from "@/modules/customer-service/schemas";
import type {
  AcceptClaimResult,
  SendMessageResult,
} from "@/modules/customer-service/types";
import type { AiProposalView } from "@/server/ai/types";

/**
 * What the page keeps to itself, as it can be given at the start. A real page starts with `{}`; the preview of the
 * states starts a screen in the middle of an action (a sending that failed, the window of a claim).
 */
export type PageUi = {
  /** The preview of the loading state: the page draws skeletons. */
  isLoading?: true;
  sendResult?: SendMessageResult;
  sendError?: string;
  acceptResult?: AcceptClaimResult;
  /** "Poproś o zakończenie" was clicked: the text to start from. */
  endRequestText?: string;
  /** "Nie wymaga odpowiedzi" was just clicked: the confirmation has "Cofnij". */
  justMarkedNoReply?: true;
  showsWholeConversation?: true;
  /** "Przypomnij" is open with the calendar and this day. */
  reminderDay?: string;
  /** "Uznaj reklamację" is open. `choices` null: nothing is chosen yet. */
  claimDialog?: {
    withReturn: boolean;
    returnMethod: ClaimChoices["returnMethod"];
    choices: ClaimChoices | null;
    proposal: AiProposalView | null;
    labelName: string | null;
  };
};

/** The links out of the page, worked out on the server because they depend on the Allegro environment. */
export type PageLinks = {
  /** `https://allegro.pl`, with `.allegrosandbox.pl` on the sandbox: the offers. */
  allegroBase: string;
  /** Sales Center, with `.allegrosandbox.pl` on the sandbox: "Sprawdź w Allegro". */
  salesCenter: string;
  /** The connection of the account, for a missing scope. */
  connectAllegro: string;
};
