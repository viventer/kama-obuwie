import { requirePageUser } from "@/server/auth/guards";
import ProductDescriptionPage from "../../../_components/ProductDescriptionPage";

const TITLE = "Edytuj opis produktu";

export const metadata = { title: TITLE };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requirePageUser();
  const { id } = await params;

  return (
    <ProductDescriptionPage actor={actor} id={id} heading={TITLE} isDone />
  );
}
