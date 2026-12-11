"use server";

import { z } from "zod";
import { createAction } from "@/server/action";
import { getAllegroCustomersCsv } from "./server/queries";

export const downloadAllegroCustomersAction = createAction(
  "stats.allegroCustomersCsv",
  z.void(),
  () => getAllegroCustomersCsv(),
);
