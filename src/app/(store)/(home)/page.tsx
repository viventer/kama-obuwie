import TrustmateWidget, {
  TRUSTMATE_REVIEWS_WIDGET_ID,
} from "@/components/store/TrustmateWidget";
import {
  bestsellersSectionCategories,
  homeSliderBanners,
} from "@/lib/constants";
import { CategoryWithId } from "@/modules/catalog/schemas";
import { getProductsListingData } from "@/modules/catalog/server/products";
import { orderByProductAvailability } from "@/modules/offers/availability";
import {
  BestsellersRootCategory,
  getBestsellersData,
} from "@/modules/storefront/bestsellers";
import HomeSlider from "@/modules/storefront/components/home/HomeSlider";
import ProductSeriesSection, {
  ProductSeriesCategory,
} from "@/modules/storefront/components/home/product-series/ProductSeriesSection";
import AdvantagesBox from "@/modules/storefront/components/product/AdvantagesBox";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export default async function Page() {
  // Pobierz kategorie z bazy danych
  const categoriesFromDB =
    await getDocumentsFromAdminDB<CategoryWithId>("categories");

  const products = await getProductsListingData(
    categoriesFromDB!.map((category) => category.id),
    8,
  );

  const productSeriesCategories: ProductSeriesCategory[] = Object.entries(
    products,
  ).map(([categoryId, products]) => {
    const matchingCategory = categoriesFromDB?.find(
      (dbCategory) => dbCategory.id == categoryId,
    );

    const sortedProducts = products.sort((a, b) =>
      orderByProductAvailability(a, b),
    );

    return {
      name: matchingCategory!.name,
      rootCategory: matchingCategory!.rootCategory as BestsellersRootCategory,
      id: matchingCategory!.id,
      thumbnailUrl: sortedProducts[0].thumbnailUrl,
    };
  });

  const homeSliderBannersWithCategoryIds = homeSliderBanners.map((banner) => {
    const matchingCategory = categoriesFromDB?.find(
      (dbCategory) =>
        dbCategory.name === banner.destination.categoryName &&
        dbCategory.rootCategory === banner.destination.rootCategory,
    );

    return {
      ...banner,
      destination: {
        ...banner.destination,
        categoryId: matchingCategory?.id,
      },
    };
  });

  const bestsellersCategoriesWithCategoryIds = bestsellersSectionCategories.map(
    (category) => {
      const matchingCategory = categoriesFromDB?.find(
        (dbCategory) =>
          dbCategory.name === category.name &&
          dbCategory.rootCategory === category.rootCategory,
      );

      return {
        ...category,
        id: matchingCategory?.id,
      };
    },
  );

  return (
    <div className="flex flex-col gap-16 mt-4">
      <section className="flex flex-col gap-8 border-b-1 pb-16">
        <HomeSlider banners={homeSliderBannersWithCategoryIds} />
        <div className="flex gap-8 flex-col lg:flex-row">
          <TrustmateWidget className="flex-2 bg-card rounded-xs" />
          <AdvantagesBox className="bg-transparent px-0 py-0 lg:bg-card lg:px-6 lg:py-4" />
        </div>
      </section>
      <ProductSeriesSection
        categories={productSeriesCategories}
        bestsellersData={getBestsellersData(
          products,
          bestsellersCategoriesWithCategoryIds,
        )}
      />
      <section className="flex flex-col gap-2">
        <h2 className="text-xl md:text-2xl font-medium pb-2">
          Co klienci mówią o nas?
        </h2>
        <TrustmateWidget widgetId={TRUSTMATE_REVIEWS_WIDGET_ID} />
      </section>
    </div>
  );
}
