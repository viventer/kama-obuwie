import { NextResponse } from "next/server";
import { RequestLinkSchema } from "@/modules/returns/schemas";
import { limitFormUse, requestLink } from "@/modules/returns/server/service";
import { returnFormRoute } from "../handler";

/** "Wyślij link" and "Wyślij nowy link". 204 for every e-mail, known or not. */
export const POST = returnFormRoute(
  "returns.requestLink",
  RequestLinkSchema,
  async (input, headers) => {
    await limitFormUse("link", { headers, email: input.email });
    await requestLink(input);
    return new NextResponse(null, { status: 204 });
  },
);
