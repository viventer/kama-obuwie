import { ImageIcon } from "lucide-react";
import Image from "next/image";
import type { ReturnRow } from "@/modules/returns/schemas";

/** The products of a return: picture, name, size, quantity and the reason the customer gave. */
export default function ReturnItems({ items }: Pick<ReturnRow, "items">) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {items.map((item, index) => (
        <li key={index} className="flex items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xs bg-primary/25">
            {item.thumbnail ? (
              <Image
                src={item.thumbnail}
                width={80}
                height={80}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <ImageIcon className="size-5" aria-hidden />
            )}
          </span>
          <span className="min-w-0">
            <span className="block font-medium">
              {item.name}
              {item.size && (
                <span className="ml-2 rounded-xs bg-primary/25 px-2 py-0.5 text-xs">
                  {item.size}
                </span>
              )}
              {item.quantity > 1 && ` × ${item.quantity}`}
            </span>
            {item.reason && (
              <span className="block text-muted-foreground">{item.reason}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
