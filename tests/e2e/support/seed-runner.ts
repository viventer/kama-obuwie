import { buildCategory, buildSizingTable } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { seedCategory, seedOffer, seedProduct, seedSizingTable, seedUser } from "../../fixtures/seed";
import { buildUser } from "../../fixtures/user";
import {
  ADMIN_EMAIL,
  ADMIN_UID,
  DATABASE_ID,
  PRODUCT_BRAND,
  PRODUCT_ID,
  PROJECT_ID,
  STORAGE_OBJECT,
} from "./constants";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function admin() {
  const loaded = await import("@/firebase/firebaseAdmin");
  if (loaded.adminDB.databaseId !== DATABASE_ID) {
    throw new Error(`Odmowa: Admin SDK otworzył bazę ${loaded.adminDB.databaseId}.`);
  }
  if (loaded.adminApp.options.projectId && loaded.adminApp.options.projectId !== PROJECT_ID) {
    throw new Error("Odmowa: Admin SDK wskazuje inny projekt niż kama-obuwie-ap.");
  }
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("Odmowa: FIRESTORE_EMULATOR_HOST jest ustawione.");
  }
  return loaded;
}

export async function wipeAndSeed(): Promise<void> {
  const { adminDB, adminStorage } = await admin();
  const collections = await adminDB.listCollections();
  for (const collection of collections) {
    console.log(`wipe ${DATABASE_ID}/${collection.id}`);
    await adminDB.recursiveDelete(collection);
  }

  const file = adminStorage.bucket().file(STORAGE_OBJECT);
  await file.save(PNG, { contentType: "image/png", resumable: false });
  try {
    await file.makePublic();
  } catch {
    console.log("Storage: obiekt nadpisany, bez publicznego ACL.");
  }
  const thumbnail = file.publicUrl();

  const categoryId = await seedCategory(
    buildCategory({ name: "półbuty", rootCategory: "obuwie męskie" }),
  );
  const sizingTableId = await seedSizingTable(buildSizingTable());

  const rows = [
    { color: "czarny", code: "MC-E2E-1", productId: PRODUCT_ID },
    { color: "brązowy", code: "MC-E2E-2", productId: "e2e-product-MC-E2E-2" },
  ] as const;

  for (const row of rows) {
    const productId = row.productId;
    const offerId = `e2e-offer-${row.code}`;
    await seedOffer(
      buildOffer({
        id: offerId,
        title: `Półbuty ${PRODUCT_BRAND} ${row.color}`,
        productId,
        signature: `${PRODUCT_BRAND} ${row.code} ${row.color}`,
        colorVariantName: row.color,
        thumbnail,
      }),
    );
    await seedProduct(
      buildProduct({
        id: productId,
        brand: PRODUCT_BRAND,
        manufacturerCode: row.code,
        categoryId,
        sizingTableId,
        rootCategory: "obuwie męskie",
        colorVariants: [{ color: row.color }],
        offersIds: { [row.color]: offerId },
        editedPhotos: [{ colorVariantName: row.color, filePath: STORAGE_OBJECT }],
      }),
    );
  }

  await seedUser({
    ...buildUser({
      email: ADMIN_EMAIL,
      firstName: "E2E",
      lastName: "Admin",
      role: "ADMIN",
    }),
    id: ADMIN_UID,
  });
  console.log(`seed ${DATABASE_ID}: 1 kategoria, 1 tabela, 2 produkty, 2 oferty DTC, admin`);
}
