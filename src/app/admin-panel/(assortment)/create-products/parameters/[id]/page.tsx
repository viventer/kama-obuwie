import { requirePageUser } from "@/server/auth/guards";
import ProductParametersPage from "../../../_components/ProductParametersPage";

const TITLE = "Uzupełnij parametry produktu";

export const metadata = { title: TITLE };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requirePageUser();
  const { id } = await params;

  return <ProductParametersPage actor={actor} id={id} heading={TITLE} />;
}
