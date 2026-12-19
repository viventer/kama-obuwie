import { notFound } from "next/navigation";
import { TabPathSchema } from "@/modules/customer-service/schemas";
import { requirePageUser } from "@/server/auth/guards";

type Props = { params: Promise<{ tab: string }> };

export async function generateMetadata() {
  return { title: "Obsługa klienta" };
}

/** "Obsługa klienta" (F10): `messages`, `disputes` or `claims`, with `PageQuerySchema` in the address. Not in the menu yet. */
export default async function CustomerServicePage(props: Props) {
  await requirePageUser();
  const { tab } = await props.params;
  if (!TabPathSchema.safeParse(tab).success) notFound();
  return <h1 className="font-medium text-2xl">Obsługa klienta</h1>;
}
