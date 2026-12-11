import { type NextRequest, NextResponse } from "next/server";
import { getPublicOffer } from "@/modules/offers/server/queries";

/** Public: the product page and the cart refresh stock and prices with it. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const data = await getPublicOffer((await params).id);
  if (!data) {
    return NextResponse.json(
      { message: "Oferta nie istnieje." },
      { status: 404 },
    );
  }
  return NextResponse.json({ data });
}
