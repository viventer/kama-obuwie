import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import OrderDataWidget from "@/modules/orders/components/OrderDataWidget";
import { getOrder } from "@/modules/orders/server/queries";
import CreateLabelForm from "@/modules/shipping/components/CreateLabelForm";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Utwórz etykietę`,
  };
}

export default async function CreateLabelPage(props: Props) {
  const actor = await requirePageUser();

  const { orderId } = await props.params;
  const data = await getOrder(actor, orderId);

  if (!data?.delivery) {
    return notFound();
  }

  return (
    <FormWrapper headingText="Utwórz etykietę">
      <OrderDataWidget data={data} />
      <CreateLabelForm
        orderId={orderId}
        orderNumber={data.number ?? ""}
        delivery={data.delivery}
      />
    </FormWrapper>
  );
}
