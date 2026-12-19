import SubpageHeading from "@/components/admin/SubpageHeading";
import ReturnsListSkeleton from "@/modules/returns/components/panel/list/ReturnsListSkeleton";

export default function Loading() {
  return (
    <>
      <SubpageHeading text="Zwroty" />
      <ReturnsListSkeleton />
    </>
  );
}
