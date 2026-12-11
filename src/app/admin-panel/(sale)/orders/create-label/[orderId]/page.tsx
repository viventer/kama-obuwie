import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import OrderDataWidget from "@/modules/orders/components/OrderDataWidget";
import { OrderWithId } from "@/modules/orders/schemas";
import CreateLabelForm from "@/modules/shipping/components/CreateLabelForm";
import { requirePageUser } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";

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
  await requirePageUser();

  const { orderId } = await props.params;
  const { data } = await getDocumentFromAdminDB<OrderWithId>("orders", orderId);

  if (!data || !data?.delivery) {
    return notFound();
  }

  return (
    <FormWrapper headingText="Utwórz etykietę">
      <OrderDataWidget data={data as OrderWithId} />
      <CreateLabelForm orderData={data as OrderWithId} />
    </FormWrapper>
  );
}
