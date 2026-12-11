import Image from "next/image";
import { notFound } from "next/navigation";
import AddSizingTableButton from "@/modules/catalog/components/products/AddSizingTableButton";
import { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import { SizingTableWithId } from "@/modules/catalog/schemas";
import { requirePageUser } from "@/server/auth/guards";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";

export default async function SizingTablesFix() {
  await requirePageUser();

  const products =
    await getDocumentsFromAdminDB<LegacyProductWithId>("legacyProducts");
  const productsWithoutSizingTable = [];

  if (!products) notFound();

  for (const product of products) {
    if (!product.sizingTableId) {
      productsWithoutSizingTable.push(product);
      continue;
    }

    const { data: sizingTable } =
      await getDocumentFromAdminDB<SizingTableWithId>(
        "sizingTables",
        product.sizingTableId,
      );

    if (!sizingTable) {
      productsWithoutSizingTable.push(product);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {productsWithoutSizingTable.map((product) => (
        <div key={product.id} className="flex items-center gap-4">
          <Image
            src={
              product?.imagesUrls?.[product?.colorVariantName || ""]?.[0] || ""
            }
            alt={product.manufacturerCode!}
            height={200}
            width={200}
          />
          <div>
            {product?.brand && <p>{product.brand}</p>}
            <p>{product.manufacturerCode}</p>
            <AddSizingTableButton productId={product.id} />
          </div>
        </div>
      ))}
    </div>
  );
}
