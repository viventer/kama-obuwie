import Image from "next/image";
import { getImageUrl } from "@/lib/image-url";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import { roundToPsychologicalPrice } from "@/modules/offers/prices";
import { ProductWithId } from "../schemas";

export default function ShortProductInfo({
  product,
}: {
  product: ProductWithId;
}) {
  const colorVariantsNames = product.colorVariants
    ? product.colorVariants
        .map((variant) => getColorVariantName(variant))
        .join(", ")
    : "";

  return (
    <div className="flex gap-4 mb-8 items-center sm:flex-row flex-col">
      <Image
        src={product.samplePhoto ? getImageUrl(product.samplePhoto) : ""}
        alt=""
        width={200}
        height={200}
        className="bg-foreground/15 rounded-xs"
      />
      <section>
        {product.brand && (
          <p>
            <b>Marka:</b> {product.brand}
          </p>
        )}
        <p>
          <b>Kod producenta:</b> {product.manufacturerCode}
        </p>
        <p>
          <b>Cena zakupu:</b> {product.purchasePrice}
        </p>
        {product.suggestedPrice && (
          <p>
            <b>Cena sugerowana:</b> {product.suggestedPrice}
          </p>
        )}
        <p>
          <b>Cena docelowa:</b>{" "}
          {roundToPsychologicalPrice(product.purchasePrice * 2.73)} (
          {product.purchasePrice * 2.73})
        </p>
        {colorVariantsNames && (
          <p>
            <b>Warianty:</b> {colorVariantsNames}
          </p>
        )}
      </section>
    </div>
  );
}
