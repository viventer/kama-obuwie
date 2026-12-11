const DELIVERY_COST = 9.99;
export const FREE_DELIVERY_FROM = 55;

/** In PLN, for the value of the products in the cart. The shop pages repeat both amounts in their texts. */
export const getDeliveryCost = (productsTotal: number): number =>
  productsTotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_COST;
