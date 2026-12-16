import { buildCategory, buildSizingTable } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildOrder } from "../../fixtures/order";
import { buildProduct } from "../../fixtures/product";
import {
  seedCategory,
  seedOffer,
  seedOrder,
  seedProduct,
  seedSizingTable,
  seedUser,
} from "../../fixtures/seed";
import { buildUser } from "../../fixtures/user";
import {
  ADMIN_EMAIL,
  ADMIN_UID,
  BRAND,
  CATEGORY_ID,
  DATABASE_ID,
  PRODUCT_ID,
  SECOND_PRODUCT_ID,
  STORAGE_OBJECT,
} from "./constants";
import { seedPromotionSnapshot } from "./promotions";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const ROWS = [
  { color: "czarny", code: "MC-E2E-1", productId: PRODUCT_ID },
  { color: "brązowy", code: "MC-E2E-2", productId: SECOND_PRODUCT_ID },
] as const;

export async function wipeAndSeed(): Promise<void> {
  const { adminDB, adminStorage } = await import("@/server/firebase");
  if (adminDB.databaseId !== DATABASE_ID)
    throw new Error(
      `Refusing: the Admin SDK opened database ${adminDB.databaseId}.`,
    );
  for (const collection of await adminDB.listCollections()) {
    console.log(`wipe ${DATABASE_ID}/${collection.id}`);
    await adminDB.recursiveDelete(collection);
  }

  const file = adminStorage.bucket().file(STORAGE_OBJECT);
  await file.save(PNG, { contentType: "image/png", resumable: false });
  await file
    .makePublic()
    .catch(() => console.log("Storage: object overwritten, no public ACL."));
  const thumbnail = file.publicUrl();

  const categoryId = await seedCategory({
    ...buildCategory({ name: "półbuty", rootCategory: "obuwie męskie" }),
    id: CATEGORY_ID,
  });
  const sizingTableId = await seedSizingTable(buildSizingTable());

  for (const { color, code, productId } of ROWS) {
    const offerId = `e2e-offer-${code}`;
    await seedOffer(
      buildOffer({
        id: offerId,
        title: `Półbuty ${BRAND} ${color}`,
        productId,
        signature: `${BRAND} ${code} ${color}`,
        SKU: code,
        colorVariantName: color,
        thumbnail,
      }),
    );
    await seedProduct(
      buildProduct({
        id: productId,
        brand: BRAND,
        manufacturerCode: code,
        categoryId,
        sizingTableId,
        rootCategory: "obuwie męskie",
        colorVariants: [{ color }],
        offersIds: { [color]: offerId },
        editedPhotos: [{ colorVariantName: color, filePath: STORAGE_OBJECT }],
      }),
    );
  }

  await seedOrder(buildOrder("COD", { fulfillment: { status: "SENT" } }));

  await seedUser({
    ...buildUser({
      email: ADMIN_EMAIL,
      firstName: "E2E",
      lastName: "Admin",
      role: "ADMIN",
    }),
    id: ADMIN_UID,
  });
  await seedPromotionSnapshot(adminDB);
  console.log(
    `seed ${DATABASE_ID}: 1 category, 1 sizing table, 2 products, 2 DTC offers, 1 sent order, admin`,
  );
}
