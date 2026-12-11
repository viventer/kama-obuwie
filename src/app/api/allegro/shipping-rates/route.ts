import { getShippingRates } from "@/modules/offers/server/allegro/offerOptions";
import { guardRoute } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

/** The panel does not call it. The E2E tests do, to have the Allegro token ready before the first test. */
export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  return apiResponse("Cenniki dostaw zostały pobrane.", 200, {
    AL1: await getShippingRates(),
  });
}
