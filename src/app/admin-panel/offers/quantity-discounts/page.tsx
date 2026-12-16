import QuantityDiscountsScreen from "@/modules/quantity-discounts/components/QuantityDiscountsScreen";
import { requirePageUser } from "@/server/auth/guards";

export default async function QuantityDiscountsPage() {
  await requirePageUser();
  return <QuantityDiscountsScreen />;
}
