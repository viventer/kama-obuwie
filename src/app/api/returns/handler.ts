import { type NextRequest, NextResponse } from "next/server";
import type { z } from "zod";
import { isReturnFormOpen } from "@/modules/returns/server/service";
import { toErrorResponse } from "@/server/api-response";

/**
 * A route of the customer's return form: 404 without the InPost keys, 400 for a wrong body, 429 above the limit. An
 * error body is `{ message }` and never repeats what was typed.
 */
export function returnFormRoute<S extends z.ZodType>(
  operation: string,
  schema: S,
  run: (input: z.output<S>, headers: Headers) => Promise<Response>,
) {
  return async (request: NextRequest): Promise<Response> => {
    if (!isReturnFormOpen()) return new NextResponse(null, { status: 404 });

    const body: unknown = await request.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { message: "Nieprawidłowe dane." },
        { status: 400 },
      );
    }
    try {
      return await run(parsed.data, request.headers);
    } catch (error) {
      return toErrorResponse(
        error,
        operation,
        "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
      );
    }
  };
}
