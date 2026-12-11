"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import type { BestsellersRootCategory } from "@/modules/storefront/bestsellers";

export type ProductSeriesCategory = {
  name: string;
  rootCategory: BestsellersRootCategory;
  id: string;
  thumbnailUrl: string;
};

export default function ProductSeriesCategoriesList({
  filteredCategories,
  className,
}: {
  filteredCategories: ProductSeriesCategory[];
  className?: string;
}) {
  const router = useRouter();

  return (
    <article className={cn("overflow-x-auto scrollbar", className)}>
      <div className="grid grid-rows-2 grid-flow-col gap-2 pb-2 w-fit">
        {filteredCategories.map((category) => (
          <div
            key={category.id}
            className="bg-card border-card border-1 p-4 w-[48vw] xs:w-[40vw] max-w-[250px] rounded-xs hover:bg-transparent hover:border-border transition-all cursor-pointer active:bg-transparent"
            onClick={() => router.push(`/listing/${category.id}`)}
          >
            <Image
              src={category.thumbnailUrl}
              alt={category.name}
              width={300}
              height={300}
              sizes="(min-width: 640px) 250px, 48vw"
              className="p-2 w-full rounded-xs bg-white mb-4 aspect-square object-contain"
            />
            <h3 className="text-center font-medium sm:text-lg md:text-xl capitalize">
              {category.name}
            </h3>
          </div>
        ))}
      </div>
    </article>
  );
}
