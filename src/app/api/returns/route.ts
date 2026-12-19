import { NextResponse } from "next/server";
import { SubmitReturnSchema } from "@/modules/returns/schemas";
import { limitFormUse, submitReturn } from "@/modules/returns/server/service";
import { returnFormRoute } from "./handler";

/** "Potwierdzam zwrot". 201 with `{ returnId }`, also when InPost gave no code yet. 401 when the session has ended. */
export const POST = returnFormRoute(
  "returns.submitReturn",
  SubmitReturnSchema,
  async (input, headers) => {
    await limitFormUse("submit", { headers });
    return NextResponse.json(await submitReturn(input), { status: 201 });
  },
);
