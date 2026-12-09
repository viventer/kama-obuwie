import type { z } from "zod";
import type { OrderSchema } from "@/firebase/schemas/ordersSchemas";
import type { OfferSchema } from "@/firebase/schemas/offersSchemas";
import type { CategorySchema, ProductSchema, SizingTableSchema } from "@/firebase/schemas/productsSchemas";
import type { UserSchema } from "@/firebase/schemas/usersSchemas";
import { nextId } from "./build";

/**
 * Zapis fixture'ów do Firestore emulatora BIEŻĄCEGO workera (adminDB z env/int.ts). `id` opcjonalne;
 * pole `id` nie jest zapisywane w dokumencie (aplikacja bierze je z doc.id). Zwraca id dokumentu.
 */
async function seed<T extends { id?: string }>(collection: string, prefix: string, data: T): Promise<string> {
  const { adminDB } = await import("@/firebase/firebaseAdmin");
  const { id: given, ...doc } = data;
  const id = given ?? nextId(prefix);
  await adminDB.collection(collection).doc(id).set(doc);
  return id;
}

export const seedProduct = (p: z.output<typeof ProductSchema>) => seed("products", "product", p);
export const seedOffer = (o: z.output<typeof OfferSchema>) => seed("offers", "offer", o);
export const seedCategory = (c: z.output<typeof CategorySchema>) => seed("categories", "category", c);
export const seedSizingTable = (s: z.output<typeof SizingTableSchema>) => seed("sizingTables", "sizing", s);
export const seedOrder = (o: z.output<typeof OrderSchema>) => seed("orders", "order", o);
/** Dokument użytkownika bez konta w Auth; do sesji użyj `asRole` (tests/support/session.ts). */
export const seedUser = (u: z.output<typeof UserSchema> & { id: string }) => seed("users", "user", u);
