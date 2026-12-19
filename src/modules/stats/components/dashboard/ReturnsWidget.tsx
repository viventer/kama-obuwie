"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { ReturnBucketCount } from "@/modules/stats/sales";
import DashboardCard from "./DashboardCard";

const chartConfig = {
  count: { label: "Zwroty", color: "var(--chart-1)" },
} satisfies ChartConfig;

export default function ReturnsWidget({
  buckets,
  error,
  allegroFailed,
  className,
}: {
  buckets: ReturnBucketCount[];
  error: string | null;
  /** The numbers lack Allegro. */
  allegroFailed: boolean;
  className?: string;
}) {
  return (
    <DashboardCard title="Zwroty" className={className}>
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : (
        <>
          {allegroFailed && (
            <p role="alert" className="mb-2 text-sm text-destructive">
              Nie udało się pobrać zwrotów z Allegro. Widać tylko zwroty ze
              sklepu.
            </p>
          )}
          <ChartContainer
            config={chartConfig}
            className="aspect-auto h-[220px] w-full"
          >
            <BarChart
              data={buckets}
              layout="vertical"
              margin={{ left: 8, right: 12 }}
            >
              <CartesianGrid horizontal={false} />
              <YAxis
                dataKey="label"
                type="category"
                width={108}
                tickLine={false}
                axisLine={false}
              />
              <XAxis
                type="number"
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
              />
              <ChartTooltip
                cursor={false}
                content={<ChartTooltipContent hideLabel />}
              />
              <Bar
                dataKey="count"
                fill="var(--color-count)"
                radius={4}
                barSize={16}
              />
            </BarChart>
          </ChartContainer>
        </>
      )}
    </DashboardCard>
  );
}
