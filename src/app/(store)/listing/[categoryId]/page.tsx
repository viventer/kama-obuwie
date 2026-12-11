import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import CategoryProductsListing from "@/modules/storefront/components/listing/CategoryProductsListing";
import {
  getCategoryListingData,
  listCategoryIds,
} from "@/modules/storefront/server/queries";

export const revalidate = 86400; // 24h (ISR)

export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listCategoryIds()).map((categoryId) => ({ categoryId }));
}

type Props = {
  params: Promise<{ categoryId: string }>;
};

export default async function Page({ params }: Props) {
  const { categoryId } = await params;
  if (!categoryId || typeof categoryId !== "string") {
    notFound();
  }

  const listing = await getCategoryListingData(categoryId);
  if (!listing) {
    notFound();
  }

  const { category, isEmpty, products } = listing;

  if (isEmpty) {
    return (
      <div className="w-fit 2xs:w-full mx-auto sm:mx-0 mt-4">
        <SubpageHeading text={`${getCategoryDisplayName(category)}`} />
        <p className="text-sm text-muted-foreground">
          W tej kategorii nie ma jeszcze produktów.
        </p>
      </div>
    );
  }

  return (
    <div className="w-fit 2xs:w-full mx-auto sm:mx-0 mt-4">
      <SubpageHeading text={`${getCategoryDisplayName(category)}`} />
      <CategoryProductsListing
        products={products}
        rootCategory={category.rootCategory}
      />
    </div>
  );
}
