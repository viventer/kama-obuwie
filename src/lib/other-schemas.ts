import { z } from "zod";

export const SalesChannelSchema = z.enum(["AL1", "AL2", "POS", "DTC"]);
