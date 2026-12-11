"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel } from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/useToast";
import type { Order } from "@/modules/orders/schemas";
import { createInpostShipmentAction } from "../actions";
import { useCreateShipment } from "../hooks/useCreateShipment";
import {
  type CreateInpostShipmentForm,
  DEFAULT_PARCEL_SIZE,
  LOCKER_SIZES,
} from "../schemas";
import ReceiverSection from "./ReceiverSection";
import TextField from "./TextField";

export default function CreateLabelForm({
  orderId,
  orderNumber,
  delivery: { method, address },
}: {
  orderId: string;
  orderNumber: string;
  delivery: NonNullable<Order["delivery"]>;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const createShipment = useCreateShipment();

  const form = useForm<CreateInpostShipmentForm>({
    defaultValues: {
      orderId,
      reference: orderNumber,
      receiver: {
        company: address?.companyName || undefined,
        firstName: address?.firstName || undefined,
        lastName: address?.lastName || undefined,
        street: address?.street || "",
        buildingNumber: [address?.buildingNumber, address?.apartmentNumber]
          .filter(Boolean)
          .join(" / "),
        city: address?.city || "",
        postalCode: address?.zipCode || "",
      },
      lockerSize: "medium",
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
      createInpostShipmentAction(form.getValues()),
    );
    if (shipment) router.back();
  };

  return (
    <Form {...form}>
      <div className="flex flex-col gap-6 mt-6">
        <ReceiverSection>
          <TextField control={control} name="receiver.firstName" label="Imię" />
          <TextField
            control={control}
            name="receiver.lastName"
            label="Nazwisko"
          />
          <TextField
            control={control}
            name="receiver.company"
            label="Nazwa firmy"
          />
          <TextField control={control} name="receiver.street" label="Ulica" />
          <TextField
            control={control}
            name="receiver.buildingNumber"
            label="Numer budynku"
          />
          <TextField control={control} name="receiver.city" label="Miasto" />
          <TextField
            control={control}
            name="receiver.postalCode"
            label="Kod pocztowy"
          />
        </ReceiverSection>
        <section>
          <h3 className="font-medium text-lg">Dane przesyłki</h3>
          <div className="mt-2 flex flex-col gap-3 max-w-md">
            <TextField
              control={control}
              name="reference"
              label="Numer referencyjny"
            />
            {method === "parcelLocker" ? (
              <FormField
                control={control}
                name="lockerSize"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rozmiar przesyłki</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LOCKER_SIZES.map((option) => (
                          <SelectItem
                            className="text-base"
                            key={option.value}
                            value={option.value}
                          >
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
            ) : (
              <>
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
              </>
            )}
          </div>
        </section>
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
