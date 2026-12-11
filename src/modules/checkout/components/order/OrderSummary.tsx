"use client";

import { useEffect } from "react";
import { UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { formatZloty } from "@/lib/money";
import {
  FREE_DELIVERY_FROM,
  getDeliveryCost,
} from "@/modules/checkout/delivery";
import { useShoppingCart } from "@/modules/checkout/hooks/useShoppingCart";
import {
  CheckoutData,
  CheckoutDataForPickupPointSchema,
  CheckoutDataSchema,
} from "@/modules/checkout/schemas";
import ShippingInfo from "@/modules/storefront/components/layout/ShippingInfo";
import ShoppingCartItemsAccordion from "../ShoppingCartItemsAccordion";

export default function OrderSummary({
  orderButtonHandler,
  form,
}: {
  orderButtonHandler: () => void;
  form: UseFormReturn<CheckoutData>;
}) {
  const { cart } = useShoppingCart();

  const totalPrice = cart.reduce((sum, cartItem) => {
    return sum + cartItem.item.price * cartItem.item.quantity;
  }, 0);

  const deliveryCost = getDeliveryCost(totalPrice);
  const freeDelivery = deliveryCost === 0;

  useEffect(() => {
    form.setValue("totalToPay", (totalPrice + deliveryCost).toFixed(2));
  }, []);

  const formValues = form.watch();
  const deliveryMethod = formValues.deliveryMethod;

  const isFormValid = (() => {
    try {
      if (deliveryMethod === "parcelLocker") {
        CheckoutDataForPickupPointSchema.parse(formValues);
      } else {
        CheckoutDataSchema.parse(formValues);
      }
    } catch (err) {
      return false;
    }

    const basicFieldsValid = !!(
      formValues.firstName &&
      formValues.lastName &&
      formValues.email &&
      formValues.phoneNumber &&
      formValues.paymentMethod
    );

    if (!basicFieldsValid) return false;

    if (deliveryMethod === "courier") {
      const addressValid = !!(
        formValues.address?.city &&
        formValues.address?.postalCode &&
        formValues.address?.street &&
        formValues.address?.buildingNumber
      );
      return addressValid;
    }

    if (deliveryMethod === "parcelLocker") {
      return !!formValues.pickupPoint;
    }

    return true;
  })();

  return (
    <section className="w-fit overflow-hidden max-w-full">
      <ShoppingCartItemsAccordion cart={cart} />
      <section className="text-lg border-t-2 pt-4 mb-4">
        <p className={`${freeDelivery ? "underline decoration-success" : ""} `}>
          Koszty wysyłki: {formatZloty(deliveryCost)}
        </p>
        {!freeDelivery && (
          <p>
            Do darmowej dostawy brakuje{" "}
            {new Intl.NumberFormat("pl-PL", {
              style: "currency",
              currency: "PLN",
              minimumFractionDigits: 2,
            }).format(FREE_DELIVERY_FROM - totalPrice)}
          </p>
        )}
        <p className="font-medium">
          Do zapłaty:{" "}
          {new Intl.NumberFormat("pl-PL", {
            style: "currency",
            currency: "PLN",
            minimumFractionDigits: 2,
          }).format(totalPrice + deliveryCost)}
        </p>
      </section>
      <Button
        className="text-xl px-8 py-6 mb-2 w-full max-w-[300px]"
        variant={"important"}
        disabled={!isFormValid}
        onClick={orderButtonHandler}
      >
        Zamawiam i płacę
      </Button>
      <ShippingInfo />
    </section>
  );
}
