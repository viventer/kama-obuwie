import { Suspense } from "react";
import SubpageHeading from "@/components/admin/SubpageHeading";
import {
  OrdersStatusSkeleton,
  ProductStagesSkeleton,
  ReturnsSkeleton,
  SalesStatsSkeleton,
  SalesValueChartSkeleton,
} from "@/modules/stats/components/dashboard/DashboardSkeletons";
import OrdersStatusSection from "@/modules/stats/components/dashboard/OrdersStatusSection";
import ProductStagesSection from "@/modules/stats/components/dashboard/ProductStagesSection";
import QuickLinksWidget from "@/modules/stats/components/dashboard/QuickLinksWidget";
import ReturnsSection from "@/modules/stats/components/dashboard/ReturnsSection";
import SalesStatsSection from "@/modules/stats/components/dashboard/SalesStatsSection";
import SalesValueChartSection from "@/modules/stats/components/dashboard/SalesValueChartSection";
import { requirePageUser } from "@/server/auth/guards";

export default async function AdminDashboardPage() {
  const actor = await requirePageUser();

  return (
    <>
      <SubpageHeading text="Dashboard" />
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2 xl:items-stretch">
          <div className="flex flex-col gap-4">
            <Suspense fallback={<OrdersStatusSkeleton />}>
              <OrdersStatusSection actor={actor} />
            </Suspense>
            <Suspense fallback={<SalesStatsSkeleton />}>
              <SalesStatsSection actor={actor} />
            </Suspense>
          </div>
          <Suspense fallback={<SalesValueChartSkeleton />}>
            <SalesValueChartSection actor={actor} />
          </Suspense>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-4 xl:items-stretch">
          <Suspense fallback={<ReturnsSkeleton />}>
            <ReturnsSection actor={actor} />
          </Suspense>
          <Suspense fallback={<ProductStagesSkeleton />}>
            <ProductStagesSection actor={actor} />
          </Suspense>
          <QuickLinksWidget className="h-full" />
        </div>
      </div>
    </>
  );
}
