"use client";

import { createContext, useContext } from "react";
import type { SizingTable } from "@/modules/catalog/schemas";
import type { ExistingModel } from "@/modules/drafts/importRules";
import type { ActionResult } from "@/server/action";

/**
 * What parts of the card call on the server besides `DraftCardActions`: they change nothing in the draft. The live card
 * gives the actions, the test page its own, so the fixtures never reach a database.
 */
export type CardServices = {
  findExisting(input: {
    brand: string;
    manufacturerCode: string;
  }): Promise<ActionResult<ExistingModel[]>>;
  putSizingTable(input: {
    id: string;
    data: SizingTable;
  }): Promise<ActionResult<{ warnings: string[] }>>;
};

export const CardServicesContext = createContext<CardServices | null>(null);

export function useCardServices(): CardServices {
  const services = useContext(CardServicesContext);
  if (!services) throw new Error("The card has no services.");
  return services;
}
