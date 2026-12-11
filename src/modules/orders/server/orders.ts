"use server";

import { requireUser } from "@/server/auth/guards";
import { AppError } from "@/server/errors";
import type { OrderWithId } from "../schemas";
import * as queries from "./queries";

/** For the returns components only. Delete it when they read the order through `queries.ts`. */
export const getOrderByAllegroId = async (allegroId: string) => {
  const order = await queries.getOrderByAllegroId(
    await requireUser(),
    allegroId,
  );
  if (!order) {
    throw new AppError("NOT_FOUND", "Zamówienie o podanym ID nie istnieje.");
  }
  return order as OrderWithId;
};
