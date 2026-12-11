import { notFound } from "next/navigation";
import FormWrapper from "@/components/adminPanel/global/form/FormWrapper";
import CreateAllegroLabelForm from "@/components/adminPanel/orders/allegro/CreateAllegroLabelForm";
import OrderDataWidget from "@/components/adminPanel/orders/OrderDataWidget";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import { OrderWithId } from "@/firebase/schemas/ordersSchemas";
import { getAllegroDeliveryServices } from "@/server-actions/allegro/shipmentManagement";
import { requirePageUser } from "@/server-actions/auth/pageUser";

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

  const deliveryServices = await getAllegroDeliveryServices();
  if (!deliveryServices || !deliveryServices.AL1) {
    return notFound();
  }

  const selectedService = deliveryServices.AL1.find(
    (service) =>
      service.id?.deliveryMethodId === data.delivery?.allegroMethod?.id,
  );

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
