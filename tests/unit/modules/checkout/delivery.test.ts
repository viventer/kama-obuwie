import { expect, it } from "vitest";
import { getDeliveryCost } from "@/modules/checkout/delivery";

it("delivery costs 9.99 zł below 55 zł and nothing from 55 zł up", () => {
  expect([54.99, 55, 189.9].map(getDeliveryCost)).toEqual([9.99, 0, 0]);
});
