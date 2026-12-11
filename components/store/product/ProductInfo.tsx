import { parseProductDescription } from "@/helpers/productInfo";
import { cn } from "@/lib/utils";
import { StoreProductDataForStore } from "@/server-actions/store/getStoreProductPageData";
import ProductAdvantages from "./ProductAdvantages";
import ProductSalesDescription from "./ProductSalesDescription";
import ProductSpecifications from "./ProductSpecifications";

export default function ProductInfo({
  className,
  productData,
}: {
  className?: string;
  productData: StoreProductDataForStore;
}) {
  const { advantages, salesDescription } = parseProductDescription(
    productData.description,
  );

  return (
    <section className={cn("flex flex-col gap-8", className)}>
      {advantages.length > 0 && <ProductAdvantages advantages={advantages} />}
      {salesDescription && (
        <ProductSalesDescription salesDescription={salesDescription} />
      )}
      <ProductSpecifications
        productParameters={productData.parameters}
        productBrand={productData.brand}
      />
    </section>
  );
}
