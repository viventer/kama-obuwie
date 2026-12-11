import "server-only";

import { OrderSchema, type StoredOrder } from "@/modules/orders/schemas";
import { readDocument } from "@/server/read-document";

/** Public: whoever has the link from the e-mail sees the order, without a session. Null when it does not exist. */
export const getCustomerOrder = (id: string): Promise<StoredOrder | null> =>
  readDocument<StoredOrder>("orders", id, OrderSchema);
