import type { ReactElement } from "react";
import ReturnEmailLayout from "./layout";
import type { EmailName, EmailProps, Version, Wording } from "./types";
import { created } from "./wording/created";
import { createdWithoutCode } from "./wording/createdWithoutCode";
import { held } from "./wording/held";
import { link } from "./wording/link";
import { newCode } from "./wording/newCode";
import { refunded } from "./wording/refunded";
import { refundedLower } from "./wording/refundedLower";
import { rejected } from "./wording/rejected";

/**
 * Every e-mail in three wordings, A, B and C, for the owner to choose from (spec §7, wave 1 K2). Until the choice A is
 * sent. After it: in each file of `wording/` keep the chosen version, delete the two others, and replace the table
 * below, `preview.tsx` and the version argument of `composeEmail` with the chosen wording. One small commit.
 */
const emails: { [N in EmailName]: Record<Version, Wording<EmailProps[N]>> } = {
  link,
  created,
  createdWithoutCode,
  newCode,
  held,
  rejected,
  refunded,
  refundedLower,
};

/** The wording that is sent. Not a setting: the owner's choice replaces it in code. */
const SENT: Version = "A";

/** The subject and the body of an e-mail. `version` is only for the preview, the sending always uses `SENT`. */
export function composeEmail<N extends EmailName>(
  name: N,
  email: EmailProps[N],
  version: Version = SENT,
): { subject: string; react: ReactElement } {
  const wording: Wording<EmailProps[N]> = emails[name][version];
  return {
    subject: wording.subject(email),
    react: (
      <ReturnEmailLayout
        preview={wording.preview}
        heading={wording.heading}
        description={wording.description}
        sections={wording.sections(email)}
      />
    ),
  };
}

/** The names, in the order of the spec, for the preview. */
export const EMAIL_NAMES = Object.keys(emails) as EmailName[];
