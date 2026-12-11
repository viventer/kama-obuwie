import Image from "next/image";
import AddSizingTableButton from "@/modules/catalog/components/products/AddSizingTableButton";
import {
  listLegacyProductsWithoutSizingTable,
  listSizingTables,
} from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export default async function SizingTablesFix() {
  const actor = await requirePageUser();

  const [productsWithoutSizingTable, sizingTables] = await Promise.all([
    listLegacyProductsWithoutSizingTable(actor),
    listSizingTables(actor),
  ]);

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
            <AddSizingTableButton
              productId={product.id}
              sizingTables={sizingTables}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
