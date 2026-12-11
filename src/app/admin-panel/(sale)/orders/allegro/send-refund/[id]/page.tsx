import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import OrderDataWidget from "@/modules/orders/components/OrderDataWidget";
import { OrderWithId } from "@/modules/orders/schemas";
import { getOrder } from "@/modules/orders/server/queries";
import SendRefundForm from "@/modules/returns/components/SendRefundForm";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Zwróć wpłatę`,
  };
}

export default async function SendRefundPage(props: Props) {
  const actor = await requirePageUser();

  const { id } = await props.params;
  const data = await getOrder(actor, id);

  if (!data) {
    return notFound();
  }

  if (!data.allegroPayment?.paidAmount || !data.allegroPayment?.id) {
    return notFound();
  }

  return (
    <FormWrapper headingText="Zwróć wpłatę">
      <OrderDataWidget data={data as OrderWithId} />
      <SendRefundForm orderId={data.id} lineItems={data.lineItems} />
    </FormWrapper>
  );
}
