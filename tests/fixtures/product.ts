import type { z } from "zod";
import { ProductSchema } from "@/firebase/schemas/productsSchemas";
import { parseFixture } from "./build";

export function buildProduct(
  overrides: Partial<z.input<typeof ProductSchema>> = {},
) {
  return parseFixture("product", ProductSchema, {
    brand: "Marka",
    manufacturerCode: "MC-001",
    productType: "obuwie",
    rootCategory: "obuwie męskie",
    colorVariants: [{ color: "czarny" }],
    suggestedPrice: 199,
    purchasePrice: 80,
    creationStage: "done",
    ...overrides,
  });
}
