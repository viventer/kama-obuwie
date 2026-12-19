import type { z } from "zod";
import type {
  CategorySchema,
  ProductSchema,
  SizingTableSchema,
} from "@/modules/catalog/schemas";
import type { OfferSchema } from "@/modules/offers/schemas";
import type { OrderSchema } from "@/modules/orders/schemas";
import type { StoreReturnSchema } from "@/modules/returns/schemas";
import type { UserSchema } from "@/server/auth/user-schema";
import { nextId } from "./build";

/** Writes a fixture to the current worker's Firestore emulator. `id` is optional and not stored in the document (the app reads it from doc.id). Returns the document id. */
async function seed<T extends { id?: string }>(
  collection: string,
  prefix: string,
  data: T,
): Promise<string> {
  const { adminDB } = await import("@/server/firebase");
  const { id: given, ...doc } = data;
  const id = given ?? nextId(prefix);
  await adminDB.collection(collection).doc(id).set(doc);
  return id;
}

export const seedProduct = (p: z.output<typeof ProductSchema>) =>
  seed("products", "product", p);
export const seedOffer = (o: z.output<typeof OfferSchema>) =>
  seed("offers", "offer", o);
export const seedCategory = (c: z.output<typeof CategorySchema>) =>
  seed("categories", "category", c);
export const seedSizingTable = (s: z.output<typeof SizingTableSchema>) =>
  seed("sizingTables", "sizing", s);
export const seedOrder = (o: z.output<typeof OrderSchema>) =>
  seed("orders", "order", o);
export const seedStoreReturn = (r: z.output<typeof StoreReturnSchema>) =>
  seed("returns", "return", r);
/** A user document without an Auth account; for sessions use `asRole` (tests/support/session.ts). */
export const seedUser = (u: z.output<typeof UserSchema> & { id: string }) =>
  seed("users", "user", u);
