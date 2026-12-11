import { notFound } from "next/navigation";
import FormWrapper from "@/components/admin/form/FormWrapper";
import OrderDataWidget from "@/modules/orders/components/OrderDataWidget";
import { OrderWithId } from "@/modules/orders/schemas";
import CreateAllegroLabelForm from "@/modules/shipping/components/allegro/CreateAllegroLabelForm";
import { getAllegroDeliveryService } from "@/modules/shipping/server/queries";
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
  const actor = await requirePageUser();

  const { orderId } = await props.params;
  const { data } = await getDocumentFromAdminDB<OrderWithId>("orders", orderId);

  if (!data || !data?.delivery || !data.allegroId) {
    return notFound();
  }

  // D-AL2-1: etykiety dla zamówień z zamkniętego konta AL2 nie są tworzone.
  if (data.salesChannel === "AL2") {
    return (
      <FormWrapper headingText="Utwórz etykietę">
        <p className="text-sm text-destructive">
          Konto Allegro AL2 jest zamknięte. Nie można utworzyć etykiety dla tego
          zamówienia.
        </p>
      </FormWrapper>
    );
  }
  if (data.salesChannel !== "AL1") {
    return notFound();
  }

  const deliveryMethodId = data.delivery?.allegroMethod?.id;
  const selectedService =
    deliveryMethodId &&
    (await getAllegroDeliveryService(actor, deliveryMethodId));
  if (!selectedService) {
    return notFound();
  }

  return (
    <FormWrapper headingText="Utwórz etykietę">
      <OrderDataWidget data={data as OrderWithId} />
      <CreateAllegroLabelForm
        orderData={data as OrderWithId}
        deliveryService={selectedService}
      />
    </FormWrapper>
  );
}
