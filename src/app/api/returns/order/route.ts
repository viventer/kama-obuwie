import { NextResponse } from "next/server";
import { OpenOrderSchema } from "@/modules/returns/schemas";
import { limitFormUse, openOrder } from "@/modules/returns/server/service";
import { returnFormRoute } from "../handler";

/** "Dalej": the order number with the e-mail. Answers `{ orderId }` and sets the session cookie. */
export const POST = returnFormRoute(
  "returns.openOrder",
  OpenOrderSchema,
  async (input, headers) => {
    await limitFormUse("order", { headers, email: input.email });
    return NextResponse.json(await openOrder(input));
  },
);
