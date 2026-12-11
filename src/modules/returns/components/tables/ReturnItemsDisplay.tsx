import { cn } from "@/lib/utils";
import type { ReturnWithOrder } from "@/modules/returns/schemas";
import ReturnItemFromList from "./ReturnItemFromList";

interface ReturnItemsDisplayProps {
  return: ReturnWithOrder;
  className?: string;
}

export function ReturnItemsDisplay({
  return: { items, order },
  className,
}: ReturnItemsDisplayProps) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {items.map((item, index) => {
        const offer = order?.offers.find(
          ({ allegroId }) => allegroId === item.offerId,
        );

        return (
          <ReturnItemFromList
            key={`${item.offerId}-${index}`}
            item={item}
            thumbnail={offer?.thumbnail}
            signature={offer?.signature}
          />
        );
      })}
    </div>
  );
}
