import type { z } from "zod";
import { CheckoutDataSchema } from "@/firebase/schemas/checkoutSchemas";
import { FrontendOrderSchema } from "@/firebase/schemas/ordersSchemas";
import { ShoppingCartItemSchema } from "@/firebase/schemas/shoppingCartSchemas";
import { nextId, parseFixture } from "./build";

type CartItem = z.input<typeof ShoppingCartItemSchema>["item"];

/** Cart item as sent by the storefront. `price` is the CLIENT-side price. */
function buildCartItem(overrides: Partial<CartItem> = {}) {
  return parseFixture("cartItem", ShoppingCartItemSchema, {
    id: nextId("cart"),
    item: {
      offerId: "offer-1",
      productId: "product-1",
      thumbnailUrl: "https://example.invalid/t.jpg",
      categoryName: "Sneakersy",
      brand: "Marka",
      price: 199,
      size: "38",
      quantity: 1,
      formattedMainColor: "Czarny",
      isAvailable: true,
      ...overrides,
    },
  }).item;
}

function buildCheckoutData(
  overrides: Partial<z.input<typeof CheckoutDataSchema>> = {},
) {
  return parseFixture("checkoutData", CheckoutDataSchema, {
    firstName: "Jan",
    lastName: "Kowalski",
    email: "jan@test.local",
    phoneNumber: "600100200",
    address: {
      city: "Warszawa",
      postalCode: "00-001",
      street: "Testowa",
      buildingNumber: "1",
    },
    deliveryMethod: "courier",
    paymentMethod: "COD",
    totalToPay: "199.00",
    activeTab: "secondStep",
    ...overrides,
  });
}

/** Body of `POST /api/orders`: checkout form data plus cart items. */
export function buildFrontendOrder(
  overrides: {
    checkoutData?: Partial<z.input<typeof CheckoutDataSchema>>;
    items?: Partial<CartItem>[];
  } = {},
) {
  return parseFixture("frontendOrder", FrontendOrderSchema, {
    checkoutData: buildCheckoutData(overrides.checkoutData),
    shoppingCartItems: (overrides.items ?? [{}]).map(buildCartItem),
  });
}
