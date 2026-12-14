import Image from "next/image";
import { getImageUrl } from "@/lib/image-url";
import type { ProductWithId } from "../schemas";

export default function SamplePhoto({
  product: { samplePhoto, manufacturerCode },
}: {
  product: ProductWithId;
}) {
  if (!samplePhoto) return null;

  return (
    <section className="mb-8">
      <Image
        src={getImageUrl(samplePhoto)}
        alt="Zdjęcie poglądowe"
        width={500}
        height={500}
        className="w-[10rem] aspect-square object-contain bg-primary/15 border-primary border-[0.1rem] border-solid rounded-xs mb-2"
      />
      <p className="font-bold">{manufacturerCode}</p>
    </section>
  );
}
