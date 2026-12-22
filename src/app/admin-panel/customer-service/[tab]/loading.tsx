import {
  QueueSkeleton,
  ThreadSkeleton,
} from "@/modules/customer-service/components/page/EmptyStates";

/** While the list is read: the title and the shape of the page. */
export default function Loading() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-medium">Obsługa klienta</h1>
      <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <QueueSkeleton />
        <ThreadSkeleton />
      </div>
    </div>
  );
}
