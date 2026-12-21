import { describe, expect, it } from "vitest";
import {
  type ClaimChoices,
  claimStageOf,
} from "@/modules/customer-service/schemas";
import { variantFields } from "@/modules/customer-service/server/reply-fields";
import {
  claimVariant,
  planOf,
  variantsAllowed,
} from "@/modules/customer-service/server/variant-rules";
import { DATA, template, withRefund } from "../../../support/replyFixtures";

const ids = (variants: { id: string }[]) => variants.map(({ id }) => id);

describe("variants chosen by data (K4)", () => {
  it("template A: the refund state alone chooses the variant", () => {
    const refund = { amount: 37998, day: "2026-12-03", sizes: [] };
    expect(planOf(template("A"), withRefund([refund], "FULL"))).toMatchObject({
      kind: "FIXED",
      source: "DATA",
      variant: { id: "A1" },
    });
    expect(planOf(template("A"), { ...DATA })).toMatchObject({
      kind: "FIXED",
      variant: { id: "A2" },
    });
    const partial = { amount: 18999, day: "2026-12-03", sizes: ["39"] };
    expect(
      planOf(template("A"), withRefund([partial], "PARTIAL")),
    ).toMatchObject({ kind: "FIXED", variant: { id: "A3" } });
  });

  it("a refund that Allegro did not give leaves the choice to a person, with every variant", () => {
    const plan = planOf(template("A"), {
      ...DATA,
      refunds: null,
      refundState: null,
    });
    expect(plan.kind).toBe("CHOICE");
    if (plan.kind === "CHOICE")
      expect(ids(plan.options)).toEqual(["A1", "A2", "A3"]);
  });

  it("a partial refund does not prove a size was sold out: without a readable size a person chooses", () => {
    const unreadable = { amount: 18999, day: "2026-12-03", sizes: [] };
    const plan = planOf(template("A"), withRefund([unreadable], "PARTIAL"));
    expect(plan.kind).toBe("CHOICE");
    const two = withRefund(
      [
        { amount: 100, day: "2026-12-03", sizes: ["38"] },
        { amount: 100, day: "2026-12-03", sizes: ["39"] },
      ],
      "PARTIAL",
    );
    expect(planOf(template("A"), two).kind).toBe("CHOICE");
  });

  it("template B: B1 only when the refunded size is known; B2 is always a person's", () => {
    const refund = { amount: 18999, day: "2026-12-03", sizes: ["39"] };
    const known = planOf(template("B"), withRefund([refund], "PARTIAL"));
    // B2 is HUMAN, so it stays among the options and nothing is fixed.
    expect(known.kind).toBe("CHOICE");
    if (known.kind === "CHOICE")
      expect(ids(known.options)).toEqual(["B1", "B2"]);
    expect(planOf(template("B"), { ...DATA })).toEqual({
      kind: "CHOICE",
      options: [{ id: "B2", name: "Nasz błąd, zwrotu nie było" }],
    });
  });

  it("the values of a text come from data: the refunded size, the sum and the day", () => {
    const b1 = template("B").variants[0];
    const data = withRefund(
      [{ amount: 18999, day: "2026-12-03", sizes: ["39"] }],
      "PARTIAL",
    );
    const { values, missing } = variantFields(b1, data, null);
    expect(missing).toEqual([]);
    expect(values.rozmiar).toBe("39");
    expect(values.kwota_zwrotu).toBe("189,99 zł");
    expect(values.data_zwrotu).toBe("3 grudnia 2026");
  });

  it("template E: the size in the message decides, the stock is read from the offer", () => {
    const plan = planOf(template("E"), DATA);
    expect(plan.kind).toBe("BY_SIZE");
    if (plan.kind !== "BY_SIZE") return;
    expect(ids(variantsAllowed(plan.variants, DATA, "38"))).toEqual(["E1"]);
    expect(ids(variantsAllowed(plan.variants, DATA, "39"))).toEqual(["E2"]);
    // A size that the offer does not have proves nothing.
    expect(variantsAllowed(plan.variants, DATA, "45")).toEqual([]);
    expect(variantsAllowed(plan.variants, DATA, null)).toEqual([]);
  });

  it("template F: the target size decides", () => {
    const plan = planOf(template("F"), DATA);
    if (plan.kind !== "BY_SIZE") throw new Error("expected BY_SIZE");
    expect(ids(variantsAllowed(plan.variants, DATA, "40"))).toEqual(["F1"]);
    expect(ids(variantsAllowed(plan.variants, DATA, "39"))).toEqual(["F2"]);
  });

  it("without an offer nobody can prove the stock, so a person chooses", () => {
    expect(planOf(template("E"), { ...DATA, sizes: [] }).kind).toBe("CHOICE");
  });
});

describe("variants of a claim", () => {
  const choices = (patch: Partial<ClaimChoices> = {}): ClaimChoices =>
    ({
      resolution: "REFUND",
      returnMethod: "RETURN_NOT_REQUIRED",
      partialAmount: null,
      template: "C",
      ...patch,
    }) satisfies ClaimChoices;

  it("the same variant of the request for a return fits every solution", () => {
    for (const [resolution, partialAmount] of [
      ["REFUND", null],
      ["EXCHANGE", null],
      ["PARTIAL_REFUND", 5000],
    ] as const) {
      const value = choices({
        resolution,
        partialAmount,
        returnMethod: "RETURN_REQUIRED_SELLER_LABEL",
      });
      expect(claimStageOf(value)).toBe("RETURN_REQUEST");
      expect(claimVariant(template("C"), value)?.id).toBe("C2");
    }
  });

  it("without a return the solution chooses", () => {
    expect(claimVariant(template("C"), choices())?.id).toBe("C1");
    expect(
      claimVariant(template("C"), choices({ resolution: "EXCHANGE" }))?.id,
    ).toBe("C3");
  });

  it("template D has one variant, at the stage of a request for a return", () => {
    const value = choices({
      template: "D",
      returnMethod: "RETURN_ALLEGRO_FREE_RETURN",
    });
    expect(claimVariant(template("D"), value)?.id).toBe("D1");
  });
});
