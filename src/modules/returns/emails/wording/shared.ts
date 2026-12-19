import { zl } from "../format";
import type { Amounts } from "../types";

/** "przez Przelewy24" or "przelewem na podane przez Ciebie konto". Never the number itself. */
export const refundWay = (cashOnDelivery: boolean): string =>
  cashOnDelivery
    ? "przelewem na podane przez Ciebie konto"
    : "przez Przelewy24";

/** "258,99 zł" or "258,99 zł (razem z dostawą 9,99 zł)". */
export const totalWithDelivery = ({ total, delivery }: Amounts): string =>
  delivery > 0 ? `${zl(total)} (razem z dostawą ${zl(delivery)})` : zl(total);

/** How the customer is paid, once the money is sent. */
export const arrivalNote = (cashOnDelivery: boolean): string =>
  cashOnDelivery
    ? "Przelew wysłaliśmy na podane przez Ciebie konto."
    : "Pieniądze wracają przez Przelewy24. Na koncie mogą pojawić się po kilku dniach roboczych.";
