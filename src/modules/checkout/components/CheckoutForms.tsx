"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { logEvent } from "firebase/analytics";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Form } from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/useToast";
import { ItemType } from "@/lib/analytics-schemas";
import { readConsentCookie } from "@/lib/consent";
import { analytics } from "@/lib/firebase-client";
import {
  buildPurchaseUserData,
  setGtagUserData,
} from "@/modules/checkout/purchaseUserData";
import {
  checkCartItemsAvailability,
  fetchOffersData,
} from "../checkCartAvailability";
import {
  getFailureMessage,
  RequestError,
  sendOrder,
  startPayment,
} from "../checkoutApi";
import { useShoppingCart } from "../hooks/useShoppingCart";
import { CheckoutDataSchema, type PlaceOrder } from "../schemas";
import FirstStepForm from "./FirstStepForm";
import InPostSelector from "./InPostSelector";
import OrderSummary from "./order/OrderSummary";
import PaymentMethodSelector from "./PaymentMethodSelector";
import SecondStepForm from "./SecondStepForm";

export default function CheckoutForms() {
  const { showToast } = useToast();
  const { cart, clearCart, updateItemAvailability, getCartStats } =
    useShoppingCart();
  const router = useRouter();
  const { startLoading, stopLoading } = useFullPageLoading();
  const { showDialog } = useConfirmDialog();

  const form = useForm({
    resolver: zodResolver(CheckoutDataSchema),
    mode: "onSubmit", // Walidacja tylko przy submit
    reValidateMode: "onChange", // Ale ponowna walidacja podczas wpisywania po pierwszym błędzie
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phoneNumber: "",
      address: {
        city: "",
        postalCode: "",
        street: "",
        buildingNumber: "",
        apartmentNumber: "",
      },
      deliveryMethod: "courier",
      paymentMethod: "quickTransfer",
      pickupPoint: undefined,
      activeTab: "firstStep",
      totalToPay: "0",
    },
  });

  // Wyodrębniona funkcja walidacji pierwszego etapu
  const validateFirstStep = async (): Promise<boolean> => {
    return await form.trigger([
      "firstName",
      "lastName",
      "phoneNumber",
      "email",
    ]);
  };

  const goToNextStep = async () => {
    const isValid = await validateFirstStep();

    if (isValid) {
      form.setValue("activeTab", "secondStep");
    }
  };

  const activeTab = form.watch("activeTab");

  const handleTabChange = async (value: string) => {
    if (value === "secondStep") {
      const isValid = await validateFirstStep();

      if (isValid) {
        form.setValue("activeTab", value as "firstStep" | "secondStep");
      } else {
        // Wyświetl toast z komunikatem błędu
        showToast(
          "Proszę uzupełnić wszystkie wymagane pola w pierwszym etapie",
          "error",
        );
      }
    } else {
      // Zawsze pozwól na powrót do pierwszego etapu
      form.setValue("activeTab", value as "firstStep" | "secondStep");
    }
  };

  const placeOrder = async () => {
    startLoading();

    try {
      const offersData = await fetchOffersData(cart);
      const availabilityCheck = checkCartItemsAvailability(
        cart,
        offersData,
        updateItemAvailability,
      );

      const { itemCount } = getCartStats();
      if (itemCount < 1) {
        stopLoading();
        showDialog({
          message: "Twój koszyk jest pusty.",
          description:
            "Jeśli złożyłeś już zamówienie - sprawdź czy otrzymałeś potwierdzenie na email. W przypadku wystąpienia błędu - skontaktuj się z nami.",
          onConfirm: () => {
            router.push("/");
          },
          hasCancelButton: false,
          variant: "error",
          confirmText: "Strona główna",
        });

        return;
      }

      if (availabilityCheck.hasUnavailable) {
        stopLoading();

        showDialog({
          message: "Niektóre produkty są już niedostępne.",
          description: "Usuń je z koszyka przed złożeniem zamówienia.",
          onConfirm: () => {
            router.push("/shopping-cart");
          },
          hasCancelButton: false,
          variant: "error",
          confirmText: "Przejdź do koszyka",
        });

        return;
      }

      // Proceed with order placement
      const checkoutData = form.getValues();
      if (checkoutData.deliveryMethod === "parcelLocker") {
        checkoutData.address = null;
      }

      // showDialog({
      //   message: "Obecnie nie przyjmujemy zamówień poprzez sklep internetowy.",
      //   description:
      //     "Zamówienie możesz złożyć przez Allegro. Oczekujemy na podłączenie płatności online w naszym sklepie.",
      //   confirmText: "Kup przez Allegro",
      //   cancelText: "Anuluj",
      //   onConfirm: () => {
      //     window.location.href = "https://allegro.pl/uzytkownik/kama-obuwie_pl";
      //   },
      // });

      // return;

      const orderData: PlaceOrder = {
        checkoutData,
        shoppingCartItems: cart.map((cartItem) => ({ ...cartItem.item })),
      };

      const { id: orderId, totalToPay } = await sendOrder(orderData);
      clearCart();

      if (analytics) {
        if (readConsentCookie()?.marketing) {
          setGtagUserData(buildPurchaseUserData(checkoutData));
        }

        logEvent(analytics, "purchase", {
          items: cart.map(
            (cartItem) =>
              ({
                item_id: offersData[cartItem.item.offerId]?.SKU,
                item_name: offersData[cartItem.item.offerId]?.signature,
                item_brand: cartItem.item.brand,
                item_category: cartItem.item.categoryName,
                price: cartItem.item.price,
                size: cartItem.item.size,
                quantity: cartItem.item.quantity,
                item_variant: cartItem.item.formattedMainColor,
              }) as ItemType,
          ),
          transaction_id: orderId,
          value: parseFloat(totalToPay.amount),
          currency: "PLN",
        });
      }

      if (checkoutData.paymentMethod === "COD") {
        stopLoading();
        router.replace(`/order/thank-you/${orderId}`);
        return;
      }

      try {
        const { url } = await startPayment(orderId);
        window.location.href = url;
      } catch (err) {
        showToast(
          getFailureMessage(err, "Błąd podczas rejestracji transakcji P24."),
          "error",
        );
        if (err instanceof RequestError && err.status === 409) {
          router.replace(`/order/thank-you/${orderId}`);
        }
        return;
      } finally {
        stopLoading();
      }
    } catch (err) {
      stopLoading();
      showToast(
        getFailureMessage(err, "Błąd podczas składania zamówienia."),
        "error",
      );
    }
  };

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="my-4">
      <TabsList className="mb-4 gap-0 2xs:gap-2">
        <TabsTrigger
          value="firstStep"
          className="text-sm font-normal xs:text-base sm:text-lg text-white"
        >
          <span className="mr-1 aspect-square bg-primary h-full items-center justify-center rounded-xs font-bold text-normal hidden xs:flex">
            1
          </span>
          Dane{" "}
          <span className="max-w-[60px] overflow-hidden whitespace-nowrap text-ellipsis 2xs:max-w-full">
            podstawowe
          </span>
        </TabsTrigger>
        <TabsTrigger
          value="secondStep"
          className="text-sm font-normal xs:text-base sm:text-lg text-white"
        >
          <span className="aspect-square mr-1 bg-primary h-full items-center justify-center rounded-xs font-bold text-normal hidden xs:flex">
            2
          </span>
          Dostawa i płatność
        </TabsTrigger>
      </TabsList>
      <Form {...form}>
        <TabsContent value="firstStep">
          <FirstStepForm form={form} onNext={goToNextStep} />
        </TabsContent>
        <div
          className={`${
            activeTab !== "secondStep" ? "hidden" : ""
          } flex flex-col gap-8 justify-between xl:flex-row`}
        >
          <div className="space-y-8 flex-1">
            <TabsContent value="secondStep">
              <SecondStepForm form={form} />
            </TabsContent>
            <InPostSelector form={form} />
            <PaymentMethodSelector form={form} />
          </div>
          <OrderSummary orderButtonHandler={placeOrder} form={form} />
        </div>
      </Form>
    </Tabs>
  );
}
