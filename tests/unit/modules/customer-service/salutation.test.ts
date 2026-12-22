import { describe, expect, it } from "vitest";
import { salutationOf } from "@/modules/customer-service/server/salutation";

const formOf = (messages: string[], firstName: string | null = null) =>
  salutationOf(messages, firstName).form;

describe("salutationOf (K7)", () => {
  it.each([
    ["Kupiłam buty w zeszłym tygodniu i nadal ich nie mam.", "PANI"],
    ["Zamówiłem rozmiar 42, a przyszło 41.", "PAN"],
    ["Dzień dobry, chciałabym wymienić buty na większe.", "PANI"],
    ["Chciałbym zapytać o rozmiar 44.", "PAN"],
    // No Polish letters, and one typo.
    ["Kupilam buty a dostalam inne", "PANI"],
    ["Zamowilem buty, dostalem pusty karton", "PAN"],
    ["Kupilem buty i nie dosztalem zwrotu", "PAN"],
    ["Jestem zdenerwowana, bo nikt nie odpisuje.", "PANI"],
    ["Jestem zadowolony z butów, ale rozmiar jest za mały.", "PAN"],
  ])("reads the form from %j", (text, form) => {
    expect(formOf([text])).toBe(form);
  });

  it("says why, with the word that decided", () => {
    const result = salutationOf(["Kupiłam buty."], "Marek");
    expect(result).toMatchObject({ form: "PANI", source: "TEXT" });
    expect(result.explanation).toContain("Kupiłam");
  });

  it.each([
    // Somebody else's form, or a noun that ends the same way.
    "Moja żona kupiła te buty, a mąż zamówił drugie.",
    "Mam problem z zamówieniem.",
    "Zapakowane było w pudełko z materiałem, który się rozkleja, a stylem różni się od zdjęcia.",
    "Pod modelem na zdjęciu nie ma informacji o rozmiarze.",
    "Dzień dobry, proszę o informację.",
    "",
  ])("leaves the form open for %j", (text) => {
    const result = salutationOf([text], null);
    expect(result).toMatchObject({ form: "PANSTWO", source: "DEFAULT" });
  });

  it("uses both forms of one conversation as Państwo, and does not fall back to the order name", () => {
    const result = salutationOf(
      ["Kupiłam buty.", "Dzwonił do mnie mąż, zamówiłem je razem z nim."],
      "Marek",
    );
    expect(result.form).toBe("PANSTWO");
    expect(result.source).toBe("DEFAULT");
  });

  it("ignores quoted text and lines that start with >", () => {
    expect(
      formOf([
        "Napisali Państwo: „Zamówiłem buty”.\n> Kupiłem buty\nNie rozumiem tej odpowiedzi.",
      ]),
    ).toBe("PANSTWO");
  });

  it("falls back to the first name of the order, only when it is a known one", () => {
    expect(salutationOf(["Dzień dobry."], "Anna Kowalska")).toMatchObject({
      form: "PANI",
      source: "ORDER_NAME",
    });
    expect(salutationOf(["Dzień dobry."], "Marek")).toMatchObject({
      form: "PAN",
      source: "ORDER_NAME",
    });
    // Unisex or unknown: do not guess.
    expect(formOf(["Dzień dobry."], "Zorgblat")).toBe("PANSTWO");
    expect(formOf(["Dzień dobry."], "   ")).toBe("PANSTWO");
  });

  it("prefers the text over the name in the order", () => {
    expect(formOf(["Kupiłem buty."], "Anna")).toBe("PAN");
  });
});
