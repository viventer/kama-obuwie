import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runQuantityDiscounts } from "@/modules/quantity-discounts/server/service";
import { requireUser } from "@/server/auth/guards";
import { logError } from "@/server/errors";
import { qstashPostHandler } from "@/server/jobs/qstashRoute";

/** `runId`: the run that "Uruchom teraz" started. The nightly schedule sends no body. */
const BodySchema = z.object({ runId: z.uuid().optional() });

async function handler(req: NextRequest) {
  try {
    const { runId } = BodySchema.parse(await req.json().catch(() => ({})));
    const result = await runQuantityDiscounts(await requireUser(), {
      runId,
      trigger: runId ? "panel" : "night",
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logError("quantityDiscounts.run", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = qstashPostHandler("quantity-discounts", handler);
