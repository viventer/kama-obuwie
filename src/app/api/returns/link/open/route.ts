import { NextResponse } from "next/server";
import { OpenLinkSchema } from "@/modules/returns/schemas";
import { limitFormUse, openLink } from "@/modules/returns/server/service";
import { returnFormRoute } from "../../handler";

/** Uses up the link from the e-mail. 204 and the session cookie, or 400 when it is used or expired. */
export const POST = returnFormRoute(
  "returns.openLink",
  OpenLinkSchema,
  async (input, headers) => {
    await limitFormUse("openLink", { headers });
    await openLink(input);
    return new NextResponse(null, { status: 204 });
  },
);
