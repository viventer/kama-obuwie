import { NextResponse } from "next/server";
import { refreshPromotions } from "@/modules/promotions/server/service";
import { requireUser } from "@/server/auth/guards";
import { logError } from "@/server/errors";
import { qstashPostHandler } from "@/server/jobs/qstashRoute";

/** Reads the highlight data from Allegro: every night and after "Odśwież". 500 makes QStash deliver again. */
async function handler() {
  try {
    await refreshPromotions(await requireUser());
    return NextResponse.json({ ok: true });
  } catch (error) {
    logError("promotions.refresh", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = qstashPostHandler("promotions-refresh", handler);
