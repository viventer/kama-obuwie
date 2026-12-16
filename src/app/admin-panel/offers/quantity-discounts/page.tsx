import QuantityDiscountsScreen from "@/modules/quantity-discounts/components/QuantityDiscountsScreen";
import {
  getQuantityDiscountsSettings,
  getQuantityDiscountsTable,
} from "@/modules/quantity-discounts/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function QuantityDiscountsPage() {
  const actor = await requirePageUser();
  const settings = await getQuantityDiscountsSettings(actor);
  // Not awaited: Allegro takes seconds, and the settings show at once. Not read at all while a run works.
  const table = settings.running ? null : getQuantityDiscountsTable(actor);

  return (
    <QuantityDiscountsScreen
      settings={settings}
      table={table}
      now={new Date().toISOString()}
    />
  );
}
