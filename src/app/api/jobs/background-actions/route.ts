import { NextRequest, NextResponse } from "next/server";
import { handleJob } from "@/modules/background-actions/server/service";
import { logError } from "@/server/errors";
import { qstashPostHandler } from "@/server/jobs/qstashRoute";

/** The worker of background actions. The outcome of an operation is saved and answered with 200; 500 makes QStash deliver again. */
async function handler(req: NextRequest) {
  try {
    await handleJob(await req.json());
    return NextResponse.json({ ok: true });
  } catch (error) {
    logError("backgroundActions.job", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = qstashPostHandler("background-actions", handler);
