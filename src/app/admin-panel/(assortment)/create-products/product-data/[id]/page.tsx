import { notFound } from "next/navigation";
import { getImageUrl } from "@/lib/image-url";
import LongProductInfo from "@/modules/catalog/components/LongProductInfo";
import PhotosReorder from "@/modules/catalog/components/PhotosReorder";
import PhotosDownloadButton from "@/modules/catalog/components/products/PhotosDownloadButton";
import ShortProductInfo from "@/modules/catalog/components/ShortProductInfo";
import { getProduct, listCategories } from "@/modules/catalog/server/queries";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Dane produktu`,
  };
}

export default async function ProductDataPage(props: Props) {
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getProduct(actor, id);
  if (!data) {
    notFound();
  }

  const allCategories = await listCategories(actor);
  if (allCategories.length === 0) {
    notFound();
  }
  const category = allCategories.find((c) => c.id === data.categoryId);

  const matchingCategories = data?.matchingCategoriesIds?.map((categoryId) => {
    const foundCategory = allCategories.find((cat) => cat.id === categoryId);
    return foundCategory ? foundCategory.name : "";
  });

  if (!data.editedPhotos) {
    notFound();
  }
  const photosWithUrls = data.editedPhotos.map((photo) => ({
    ...photo,
    url: getImageUrl(photo.filePath),
  }));

  return (
    <div className="flex flex-col gap-4">
      <ShortProductInfo product={data} />
      <div className="w-xl max-w-3xl">
        <PhotosReorder photos={photosWithUrls} readonly={true} />
      </div>
      <section className="flex gap-4 flex-wrap">
        <PhotosDownloadButton
          productType={data.productType}
          manufacturerCode={data.manufacturerCode}
          productId={data.id}
          imagesType="raw"
          className="mb-0"
        />
        <PhotosDownloadButton
          productType={data.productType}
          manufacturerCode={data.manufacturerCode}
          productId={data.id}
          imagesType="edited"
          className="bg-primary/70 hover:bg-primary/100 mb-4"
        />
      </section>
      <LongProductInfo
        product={data}
        category={category}
        matchingCategories={matchingCategories}
      />
    </div>
  );
}
