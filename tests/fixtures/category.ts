import type { z } from "zod";
import {
  CategorySchema,
  SizingTableSchema,
} from "@/firebase/schemas/productsSchemas";
import { parseFixture } from "./build";

export function buildCategory(
  overrides: Partial<z.input<typeof CategorySchema>> = {},
) {
  return parseFixture("category", CategorySchema, {
    name: "Sneakersy",
    rootCategory: "obuwie męskie",
    allegroCategoryId: "0000",
    variantParameters: [],
    ...overrides,
  });
}

export function buildSizingTable(
  overrides: Partial<z.input<typeof SizingTableSchema>> = {},
) {
  return parseFixture("sizingTable", SizingTableSchema, {
    name: "Tabela testowa",
    insoleLengths: [
      { size: "38", insoleLength: 24.5 },
      { size: "39", insoleLength: 25.2 },
    ],
    sizingAccuracy: "normalna",
    ...overrides,
  });
}
