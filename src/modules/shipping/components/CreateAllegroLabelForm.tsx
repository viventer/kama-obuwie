"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import { Button } from "@/components/admin/ui/button";
import { Form, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { useToast } from "@/hooks/useToast";
import type { Order } from "@/modules/orders/schemas";
import { createAllegroShipmentAction } from "../actions";
import { useCreateShipment } from "../hooks/useCreateShipment";
import {
  type CreateAllegroShipmentForm,
  DEFAULT_PARCEL_SIZE,
  INPOST_SENDING_METHODS,
} from "../schemas";
import ReceiverSection from "./ReceiverSection";
import TextField from "./TextField";

type Address = NonNullable<NonNullable<Order["delivery"]>["address"]>;

export default function CreateAllegroLabelForm({
  orderId,
  orderNumber,
  address,
  isInpost,
}: {
  orderId: string;
  orderNumber: string;
  address: Address;
  /** InPost carries the parcel of this Allegro order. */
  isInpost: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const createShipment = useCreateShipment();

  const form = useForm<CreateAllegroShipmentForm>({
    defaultValues: {
      orderId,
      reference: orderNumber,
      textOnLabel: orderNumber,
      receiver: {
        name:
          address.firstName && address.lastName
            ? `${address.firstName} ${address.lastName}`
            : undefined,
        company: address.companyName || undefined,
        street: address.street,
        postalCode: address.zipCode,
        city: address.city,
      },
      size: DEFAULT_PARCEL_SIZE,
    },
  });
  const { control } = form;

  const handleReject = () => {
    router.back();
    showToast("Zmiany zostały odrzucone.", "default");
  };

  const handleSubmit = async () => {
    const shipment = await createShipment(
      createAllegroShipmentAction(form.getValues()),
    );
    if (!shipment) return;
    if (shipment.isPickupAvailable && !isInpost && shipment.isSaved) {
      router.replace(
        `/admin-panel/orders/pickup/${orderId}?shipmentId=${shipment.shipmentId}`,
      );
    } else {
      router.back();
    }
  };

  return (
    <Form {...form}>
      <div className="flex flex-col gap-6 mt-6">
        <ReceiverSection>
          <TextField
            control={control}
            name="receiver.name"
            label="Imię i nazwisko"
          />
          <TextField
            control={control}
            name="receiver.company"
            label="Nazwa firmy"
          />
          <TextField control={control} name="receiver.street" label="Ulica" />
          <TextField
            control={control}
            name="receiver.postalCode"
            label="Kod pocztowy"
          />
          <TextField control={control} name="receiver.city" label="Miasto" />
        </ReceiverSection>
        <section>
          <h3 className="font-medium text-lg">Dane przesyłki</h3>
          <div className="mt-2 flex flex-col gap-3 max-w-md">
            <TextField
              control={control}
              name="reference"
              label="Numer referencyjny"
            />
            <TextField
              control={control}
              name="textOnLabel"
              label="Tekst na etykiecie"
            />
            <TextField
              control={control}
              name="size.lengthCm"
              label="Długość (cm)"
            />
            <TextField
              control={control}
              name="size.widthCm"
              label="Szerokość (cm)"
            />
            <TextField
              control={control}
              name="size.heightCm"
              label="Wysokość (cm)"
            />
            <TextField
              control={control}
              name="size.weightKg"
              label="Waga (kg)"
            />
          </div>
        </section>
        {isInpost && (
          <FormField
            control={control}
            name="inpostSendingMethod"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Sposób nadania</FormLabel>
                <SingleSelect
                  value={field.value}
                  onChange={field.onChange}
                  availableOptions={INPOST_SENDING_METHODS}
                  defaultValue="dispatch_order"
                />
              </FormItem>
            )}
          />
        )}
      </div>
      <div className="flex mt-8 gap-4">
        <Button onClick={handleSubmit} className="w-fit">
          Wygeneruj etykietę
        </Button>
        <Button onClick={handleReject} className="w-fit" variant="destructive">
          Odrzuć
        </Button>
      </div>
    </Form>
  );
}
