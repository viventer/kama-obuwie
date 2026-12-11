"use server";

import { refresh } from "next/cache";
import { createAction } from "@/server/action";
import { ChangeOrderStatusSchema } from "./change-status";
import { changeOrderStatus } from "./server/service";

export const changeOrderStatusAction = createAction(
  "orders.changeStatus",
  ChangeOrderStatusSchema,
  async (actor, input) => {
    const result = await changeOrderStatus(actor, input);
    refresh();
    return result;
  },
);
