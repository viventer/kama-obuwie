import { NextResponse } from "next/server";
import { toErrorResponse } from "@/server/api-response";
import { getInpostGeowidgetToken } from "@/server/env";

export async function GET() {
  try {
    const token = getInpostGeowidgetToken();

    if (!token) {
      return NextResponse.json(
        { message: "InPost token not configured" },
        { status: 500 },
      );
    }

    return NextResponse.json({ token });
  } catch (error) {
    return toErrorResponse(
      error,
      "inpost.geowidgetToken",
      "Failed to get InPost token",
    );
  }
}
