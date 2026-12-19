import { render } from "@react-email/components";
import { describe, expect, it } from "vitest";
import { composeEmail } from "@/modules/returns/emails";
import { buildReturnEmail } from "@/modules/returns/server/emails";
import { buildMockupReturns } from "../../../fixtures/returns";

const { orders, returns } = buildMockupReturns(
  new Date("2026-12-11T12:00:00.000Z"),
);

describe("confirmation of a return", () => {
  it("holds the statement with its date and time in Polish time, in every version, and no account number", async () => {
    // Cash on delivery: the return has the customer's account number, which must never reach an e-mail.
    const stored = returns.find(({ bankAccount }) => bankAccount)!;
    const order = orders.find(({ number }) => number === stored.orderNumber)!;
    const email = {
      ...buildReturnEmail(stored, order),
      products: 17998,
      delivery: 0,
      total: 17998,
      // 12:05 UTC is 13:05 in Poland in December.
      submittedAt: "2026-12-15T12:05:00.000Z",
    };
    // Customer-controlled text must come out escaped.
    email.items[0].name = '<script>alert("x")</script>';

    for (const name of ["created", "createdWithoutCode"] as const) {
      for (const version of ["A", "B", "C"] as const) {
        const { react } = composeEmail(
          name,
          {
            ...email,
            code: "5917024683",
            codeExpiresAt: "2026-12-29T22:59:00Z",
          },
          version,
        );
        const html = await render(react);
        const where = `${name} ${version}`;

        expect(html, where).toContain(stored.orderNumber);
        expect(html, where).toContain("15.12.2026");
        expect(html, where).toContain("13:05");
        expect(html, where).toContain("odstąpienie od umowy");
        // The quantity of the declared pairs.
        expect(html, where).toMatch(/2\s+pary/);
        expect(html, where).not.toContain("<script>alert");
        expect(html, where).toContain("&lt;script&gt;");
        expect(html, where).not.toContain(stored.bankAccount!.number);
        expect(html, where).not.toContain(stored.bankAccount!.owner);
      }
    }
  });
});
