import { notFound, redirect } from "next/navigation";
import FormWrapper from "@/components/adminPanel/global/form/FormWrapper";
import CreateAllegroLabelForm from "@/components/adminPanel/orders/allegro/CreateAllegroLabelForm";
import RequestPickupForm from "@/components/adminPanel/orders/forms/RequestPickupForm";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import { OrderWithId } from "@/firebase/schemas/ordersSchemas";
import { getPickupProposals } from "@/server-actions/allegro/shipmentManagement";
import { requirePageUser } from "@/server-actions/auth/pageUser";

type Props = {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: `Zamów podjazd`,
  };
}

export default async function RequestPickupPage(props: Props) {
  await requirePageUser();

  const { orderId } = await props.params;
  const searchParams = await props.searchParams;
  const shipmentId = searchParams.shipmentId as string;

  const { data } = await getDocumentFromAdminDB<OrderWithId>("orders", orderId);

  if (!data) {
    return notFound();
  }

  // D-AL2-1: konto AL2 jest zamknięte, zamówienie AL2 nigdy nie trafia do API Allegro.
  if (data.salesChannel === "AL2") {
    return (
      <FormWrapper headingText="Zamów podjazd">
        <p className="text-sm text-destructive">
          Konto Allegro AL2 jest zamknięte. Nie można zamówić podjazdu dla tego
          zamówienia.
        </p>
      </FormWrapper>
    );
  }
  if (data.salesChannel !== "AL1") {
    return notFound();
  }

  const pickupProposals = await getPickupProposals(shipmentId, "AL1");

  if (!pickupProposals || pickupProposals.length === 0) {
    redirect("/admin-panel/orders/processing");
  }

  return (
    <FormWrapper headingText="Zamów podjazd">
      {data.shipment?.carrier && (
        <p className="text-muted-foreground text-sm">
          Przewoźnik:{" "}
          <span className="font-medium">{data.shipment?.carrier}</span>
        </p>
      )}
      <RequestPickupForm
        shipmentData={data.shipment}
        pickupProposals={pickupProposals}
        shipmentId={shipmentId}
        orderId={orderId}
        salesChannel="AL1"
      />
    </FormWrapper>
  );
}
