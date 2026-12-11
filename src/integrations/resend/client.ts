import "server-only";

import type { ReactElement } from "react";
import { type CreateEmailResponseSuccess, Resend } from "resend";
import { publicEnv } from "@/lib/public-env";
import { getResendEnv } from "@/server/env";

let resendClient: Resend | undefined;

// Created on first use, so a build does not need the Resend key.
function getResend(): Resend {
  resendClient ??= new Resend(getResendEnv().RESEND_API_KEY);
  return resendClient;
}

/** Sends one e-mail. Outside production every e-mail goes to one developer address instead of `to`. */
export async function sendEmail({
  to,
  subject,
  react,
}: {
  to: string;
  subject: string;
  react: ReactElement;
}): Promise<CreateEmailResponseSuccess> {
  const isProduction = publicEnv.nodeEnv === "production";

  const { data, error } = await getResend().emails.send({
    from: isProduction
      ? "kama-obuwie.pl <email@powiadomienia.kama-obuwie.pl>"
      : "dev-kama <onboarding@resend.dev>",
    to: isProduction
      ? [to]
      : [
          getResendEnv().EMAIL_NONPROD_RECIPIENT ??
            "studio.codebucket@gmail.com",
        ],
    subject,
    react,
  });
  if (error) throw new Error(`Resend: ${error.name}: ${error.message}`);
  return data;
}
