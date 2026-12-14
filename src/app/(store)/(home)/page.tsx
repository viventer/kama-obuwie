import HomeSlider from "@/modules/storefront/components/home/HomeSlider";
import ProductSeriesSection from "@/modules/storefront/components/home/product-series/ProductSeriesSection";
import TrustmateWidget, {
  TRUSTMATE_REVIEWS_WIDGET_ID,
} from "@/modules/storefront/components/layout/TrustmateWidget";
import AdvantagesBox from "@/modules/storefront/components/product/AdvantagesBox";
import { getHomePageData } from "@/modules/storefront/server/queries";

export default async function Page() {
  const { banners, productSeriesCategories, bestsellers } =
    await getHomePageData();

  return (
    <div className="flex flex-col gap-16 mt-4">
      <section className="flex flex-col gap-8 border-b-1 pb-16">
        <HomeSlider banners={banners} />
        <div className="flex gap-8 flex-col lg:flex-row">
          <TrustmateWidget className="flex-2 bg-card rounded-xs" />
          <AdvantagesBox className="bg-transparent px-0 py-0 lg:bg-card lg:px-6 lg:py-4" />
        </div>
      </section>
      <ProductSeriesSection
        categories={productSeriesCategories}
        bestsellersData={bestsellers}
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
