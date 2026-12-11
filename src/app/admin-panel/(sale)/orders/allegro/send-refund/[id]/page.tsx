import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import OrderDataWidget from "@/modules/orders/components/OrderDataWidget";
import { OrderWithId } from "@/modules/orders/schemas";
import SendRefundForm from "@/modules/returns/components/SendRefundForm";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";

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
  await requirePageUser();

  const { id } = await props.params;
  const { data } = await getDocumentFromAdminDB<OrderWithId>("orders", id);

  if (!data) {
    return notFound();
  }

  if (!data.allegroPayment?.paidAmount || !data.allegroPayment?.id) {
    return notFound();
  }

  return (
    <FormWrapper headingText="Zwróć wpłatę">
      <OrderDataWidget data={data as OrderWithId} />
      <SendRefundForm
        refund={data?.refund}
        paymentId={data.allegroPayment?.id}
        lineItems={data.lineItems}
        salesChannel={data.salesChannel}
        allegroOrderId={data.allegroId}
      />
    </FormWrapper>
  );
}
