import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import { CategoryWithId } from "@/modules/catalog/schemas";
import { getProductsListingData } from "@/modules/catalog/server/products";
import { orderByProductAvailability } from "@/modules/offers/availability";
import CategoryProductsListing from "@/modules/storefront/components/listing/CategoryProductsListing";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";

export const revalidate = 86400; // 24h (ISR)

export const dynamicParams = true;

export async function generateStaticParams() {
  const categories =
    await getDocumentsFromAdminDB<CategoryWithId>("categories");
  return (categories ?? [])
    .filter((category) => Boolean(category.id))
    .map((category) => ({ categoryId: category.id }));
}

type Props = {
  params: Promise<{ categoryId: string }>;
};

export default async function Page({ params }: Props) {
  const { categoryId } = await params;
  if (!categoryId || typeof categoryId !== "string") {
    notFound();
  }

  const category = await getDocumentFromAdminDB<CategoryWithId>(
    "categories",
    categoryId,
  );

  if (!category.data) {
    notFound();
  }

  const products = await getProductsListingData([categoryId]);
  const productsInCategory = products[categoryId];
  if (!productsInCategory || productsInCategory.length === 0) {
    return (
      <div className="w-fit 2xs:w-full mx-auto sm:mx-0 mt-4">
        <SubpageHeading text={`${getCategoryDisplayName(category.data)}`} />
        <p className="text-sm text-muted-foreground">
          W tej kategorii nie ma jeszcze produktów.
        </p>
      </div>
    );
  }

  const filteredProducts = productsInCategory
    ?.filter((product) => product.isActive)
    .sort((a, b) => orderByProductAvailability(a, b));

  return (
    <div className="w-fit 2xs:w-full mx-auto sm:mx-0 mt-4">
      <SubpageHeading text={`${getCategoryDisplayName(category.data)}`} />
      <CategoryProductsListing
        products={filteredProducts}
        rootCategory={category.data.rootCategory}
      />
    </div>
  );
}
