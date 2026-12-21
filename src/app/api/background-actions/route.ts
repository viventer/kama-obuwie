import { NextRequest, NextResponse } from "next/server";
import { ActionsQuerySchema } from "@/modules/background-actions/schemas";
import { getBackgroundActions } from "@/modules/background-actions/server/queries";
import { getIndicator } from "@/modules/customer-service/server/queries";
import type { IndicatorView } from "@/modules/customer-service/types";
import { toErrorResponse } from "@/server/api-response";
import { guardRoute, requireUser } from "@/server/auth/guards";
import type { Actor } from "@/server/auth/permissions";
import { logError } from "@/server/errors";

/**
 * The tile of customer service rides on this poll (F10), but never breaks it: a failed read is logged and answered as
 * null, and the actions are returned as always.
 */
async function readCustomerService(
  actor: Actor,
): Promise<IndicatorView | null> {
  try {
    return await getIndicator(actor);
  } catch (error) {
    logError("customerService.indicator", error);
    return null;
  }
}

/**
 * The state of background actions for the panel, read by polling. A route and not a server action: the browser runs
 * server actions one at a time, so a slow poll would hold up the clicks of the user (docs/architecture.md).
 */
export async function GET(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;
  try {
    const query = ActionsQuerySchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    if (!query.success) {
      return NextResponse.json(
        { message: "Nieprawidłowe zapytanie" },
        { status: 400 },
      );
    }
    const actor = await requireUser();
    // The read of one action (`?id=`) is for the rows of the tab and has no use for the tile.
    const [body, customerService] = await Promise.all([
      getBackgroundActions(actor, query.data),
      query.data.id ? undefined : readCustomerService(actor),
    ]);
    return NextResponse.json(
      customerService === undefined ? body : { ...body, customerService },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return toErrorResponse(
      error,
      "backgroundActions.read",
      "Nie udało się odczytać stanu akcji.",
    );
  }
}
