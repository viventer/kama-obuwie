import "server-only";

import type { z } from "zod";
import { adminDB } from "@/server/firebase";
import { readDocument } from "@/server/read-document";
import {
  type DraftPhoto,
  DraftPhotoSchema,
  type DraftPhotoWithId,
  type PhotoImport,
  PhotoImportSchema,
  type PhotoImportWithId,
  type ProductDraft,
  ProductDraftSchema,
  type ProductDraftWithId,
} from "../schemas";

/** The three collections of the module. None needs a composite index, and the browser has no access (spec §9). */
export const drafts = () => adminDB.collection("productDrafts");
export const photoImports = () => adminDB.collection("photoImports");
export const draftPhotos = () => adminDB.collection("draftPhotos");

/**
 * What goes to Firestore: checked by the schema, without the `id` and without `undefined`, which Firestore refuses.
 * Write it with `set`: `update` would read a size like "36.5" as a path.
 */
export function toDocument<S extends z.ZodType>(
  schema: S,
  value: z.input<S>,
): FirebaseFirestore.DocumentData {
  return JSON.parse(JSON.stringify(schema.parse(value)));
}

export const readDraft = (id: string) =>
  readDocument<ProductDraftWithId>("productDrafts", id, ProductDraftSchema);

export const readImport = (id: string) =>
  readDocument<PhotoImportWithId>("photoImports", id, PhotoImportSchema);

/** For a document that a transaction has read. */
export const draftOf = (
  doc: FirebaseFirestore.DocumentSnapshot,
): ProductDraftWithId => ({ ...(doc.data() as ProductDraft), id: doc.id });

export const importOf = (
  doc: FirebaseFirestore.DocumentSnapshot,
): PhotoImportWithId => ({ ...(doc.data() as PhotoImport), id: doc.id });

export const photoOf = (
  doc: FirebaseFirestore.DocumentSnapshot,
): DraftPhotoWithId => ({
  ...(doc.data() as DraftPhoto),
  id: doc.id,
});

/** All photos of a draft or an import, also the removed ones. */
export async function readPhotosOf(
  owner: "draftId" | "importId",
  id: string,
): Promise<DraftPhotoWithId[]> {
  const snapshot = await draftPhotos().where(owner, "==", id).get();
  return snapshot.docs.map(photoOf);
}

/** The photos that exist, by id. */
export async function readPhotos(
  ids: string[],
): Promise<Map<string, DraftPhotoWithId>> {
  if (ids.length === 0) return new Map();
  const docs = await adminDB.getAll(...ids.map((id) => draftPhotos().doc(id)));
  return new Map(
    docs.filter((doc) => doc.exists).map((doc) => [doc.id, photoOf(doc)]),
  );
}

export const newPhotoDocument = (photo: DraftPhoto) =>
  toDocument(DraftPhotoSchema, photo);
