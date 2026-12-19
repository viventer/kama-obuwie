import { Skeleton } from "@/components/ui/skeleton";

/** The table while the page loads: the tabs, the search and six rows. */
export default function ReturnsListSkeleton() {
  return (
    <div role="status" className="flex max-w-[1440px] flex-col gap-3">
      <span className="sr-only">Wczytywanie zwrotów</span>
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-10 w-96" />
        <Skeleton className="h-8 w-60" />
      </div>
      <Skeleton className="h-8 w-80" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-16" />
        ))}
      </div>
    </div>
  );
}
