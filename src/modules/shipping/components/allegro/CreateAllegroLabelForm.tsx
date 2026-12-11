"use client";

import { useRouter } from "next/navigation";
import { FormEvent } from "react";
import { useForm } from "react-hook-form";
import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import SingleSelect from "@/components/admin/form/SingleSelect";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { useToast } from "@/hooks/useToast";
import { bankAccountData, senderAddress } from "@/lib/constants";
import { Order, OrderWithId } from "@/modules/orders/schemas";
import { createAllegroShipmentAction } from "@/modules/shipping/actions";
import {
  availableInpostSendingMethods,
  CreateShipmentData,
  DeliveryService,
  inpostSendingMethodsTranslation,
  PackageData,
} from "@/modules/shipping/schemas";
import { NO_RESPONSE, reportShipment } from "../reportShipment";
import AllegroPackageDataFormSection from "./AllegroPackageDataFormSection";
import AllegroReceiverAddressField from "./AllegroReceiverAddressField";

export type CreateAllegroLabelFormValues = Pick<
  CreateShipmentData,
  "receiver" | "referenceNumber" | "additionalProperties"
> & {
  package: PackageData;
};

export default function CreateAllegroLabelForm({
  orderData,
  deliveryService,
}: {
  orderData: OrderWithId;
  deliveryService: DeliveryService;
}) {
  const {
    number: orderNumber,
    buyer,
    delivery: orderDeliveryData,
  } = orderData as OrderWithId & {
    delivery: NonNullable<Order["delivery"]>;
  };

  const router = useRouter();
  const { showToast } = useToast();
  const { startLoading, stopLoading } = useFullPageLoading();

  if (!orderDeliveryData?.address) {
    router.replace("/admin-panel/orders/new");
    showToast("Nie znaleziono danych adresowych zamówienia", "error");
  }

  const form = useForm<CreateAllegroLabelFormValues>({
    defaultValues: {
      receiver: {
        name:
          orderDeliveryData?.address?.firstName &&
          orderDeliveryData?.address?.lastName
            ? `${orderDeliveryData.address.firstName} ${orderDeliveryData.address.lastName}`
            : undefined,
        company: orderDeliveryData.address?.companyName || undefined,
        street: orderDeliveryData.address!.street,
        postalCode: orderDeliveryData.address!.zipCode,
        city: orderDeliveryData.address!.city,
        countryCode: orderDeliveryData.address!.countryCode,
        email: buyer.email,
        phone: orderDeliveryData.address?.phoneNumber || undefined,
        point: orderDeliveryData?.pickupPoint?.id || undefined,
      },
      referenceNumber: orderNumber,
      package: {
        type: "PACKAGE" as const,
        length: {
          value: 64,
          unit: "CENTIMETER",
        },
        width: {
          value: 38,
          unit: "CENTIMETER",
        },
        height: {
          value: 19,
          unit: "CENTIMETER",
        },
        weight: {
          value: 1,
          unit: "KILOGRAMS",
        },
        textOnLabel: orderNumber,
      },
      additionalProperties: {},
    },
  });

  const handleReject = async (e: FormEvent) => {
    e.preventDefault();

    router.back();
    showToast("Zmiany zostały odrzucone.", "default");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    startLoading();

    const deliveryPrice = Number(orderDeliveryData?.cost?.amount) || 0;
    const refundAmount = Number(orderData.refund?.amount?.amount) || 0;
    const totalToPay = Number(orderData.summary.totalToPay.amount);

    const insuranceAmount = totalToPay - deliveryPrice - refundAmount;

    const formData = form.getValues();
    const data: CreateShipmentData = {
      deliveryMethodId: orderDeliveryData!.allegroMethod!.id,
      credentialsId: deliveryService.id?.credentialsId,
      sender: senderAddress,
      receiver: formData.receiver,
      referenceNumber: formData.referenceNumber,
      packages: [formData.package],
      insurance: {
        amount: insuranceAmount.toFixed(2),
        currency: "PLN",
      },
      labelFormat: "PDF",
    };

    if (deliveryService.carrierId === "INPOST") {
      data.additionalProperties = formData.additionalProperties;
    }

    if (
      orderData!.allegroPayment!.type === "CASH_ON_DELIVERY" &&
      deliveryService.cashOnDelivery?.forceRequireIban === false
    ) {
      data.cashOnDelivery = {
        amount: totalToPay.toFixed(2),
        currency: "PLN",
      };
    } else if (
      orderData!.allegroPayment!.type === "CASH_ON_DELIVERY" &&
      deliveryService.cashOnDelivery?.forceRequireIban === true
    ) {
      data.cashOnDelivery = {
        ...bankAccountData,
        amount: totalToPay.toFixed(2),
        currency: "PLN",
      };
    }

    const result = await createAllegroShipmentAction({
      orderId: orderData.id,
      carrierId: deliveryService.carrierId,
      data,
    }).catch(() => null);
    stopLoading();
    if (!result) {
      showToast(NO_RESPONSE, "error");
      return;
    }
    if (!result.ok) {
      showToast(result.error.message, "error");
      return;
    }

    const shipment = result.data;
    reportShipment(shipment, showToast);
    if (
      shipment.isPickupAvailable &&
      deliveryService.carrierId !== "INPOST" &&
      !shipment.warnings.includes("order")
    ) {
      router.replace(
        `/admin-panel/orders/pickup/${orderData.id}?shipmentId=${shipment.shipmentId}`,
      );
    } else {
      router.back();
    }
  };

  return (
    <Form {...form}>
      <div className="flex flex-col gap-6 mt-6">
        <AllegroReceiverAddressField />
        <AllegroPackageDataFormSection />
        {deliveryService.carrierId === "INPOST" && (
          <FormField
            control={form.control}
            name="additionalProperties.inpost#sendingMethod"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Sposób nadania</FormLabel>
                <SingleSelect
                  value={field.value}
                  onChange={field.onChange}
                  availableOptions={availableInpostSendingMethods.map(
                    (method) => ({
                      name: inpostSendingMethodsTranslation[method],
                      value: method,
                    }),
                  )}
                  defaultValue="dispatch_order"
                />
              </FormItem>
            )}
          />
        )}
      </div>
      <div className="flex mt-8 gap-4">
        <Button onClick={(e) => handleSubmit(e)} className="w-fit">
          Wygeneruj etykietę
        </Button>
        <Button
          onClick={(e) => handleReject(e)}
          className="w-fit"
          variant="destructive"
        >
          Odrzuć
        </Button>
      </div>
    </Form>
  );
}
