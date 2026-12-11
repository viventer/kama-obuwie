import Image from "next/image";
import { getImageUrl } from "@/server/storage-urls";
import type { ProductWithId } from "../schemas";

export default async function SamplePhoto({
  product: { samplePhoto, manufacturerCode },
}: {
  product: ProductWithId;
}) {
  const url = samplePhoto ? await getImageUrl(samplePhoto) : null;
  if (!url) return null;

  return (
    <section className="mb-8">
      <Image
        src={url}
        alt="Zdjęcie poglądowe"
        width={500}
        height={500}
        className="w-[10rem] aspect-square object-contain bg-primary/15 border-primary border-[0.1rem] border-solid rounded-xs mb-2"
      />
      <p className="font-bold">{manufacturerCode}</p>
    </section>
  );
}
