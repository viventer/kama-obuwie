"use client";

import ExpandableElement from "@/components/ui/ExpandableElement";
import { ParsedProductDescription } from "@/modules/catalog/productInfo";

export default function ProductSalesDescription({
  salesDescription,
}: {
  salesDescription: ParsedProductDescription["salesDescription"];
}) {
  return (
    <article>
      <ExpandableElement
        collapsedHeight={160}
        expandText="Rozwiń opis"
        collapseText="Zwiń opis"
      >
        <div
          // biome-ignore lint/security/noDangerouslySetInnerHtml: our own description, written in the panel or on Allegro
          dangerouslySetInnerHTML={{ __html: salesDescription! }}
          className="product-sales-description"
        ></div>
      </ExpandableElement>
    </article>
  );
}
