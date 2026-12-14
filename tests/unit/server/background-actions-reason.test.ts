import { describe, expect, it } from "vitest";
import { sanitizeReason } from "@/server/background-actions/errors";

describe("reasons of background action items", () => {
  it("removes e-mails, phone numbers and tokens and keeps order, offer and shipment numbers", () => {
    const cases = [
      {
        reason: "Zły adres jan.kowalski@example.pl odbiorcy",
        saved: "Zły adres [e-mail] odbiorcy",
      },
      {
        reason: "Nieprawidłowy telefon 600 700 800",
        saved: "Nieprawidłowy telefon [telefon]",
      },
      { reason: "Telefon +48600700800", saved: "Telefon [telefon]" },
      { reason: "Telefon 0048 600-700-800", saved: "Telefon [telefon]" },
      { reason: "Zamówienie #1042", saved: "Zamówienie #1042" },
      { reason: "Oferta 17762345678", saved: "Oferta 17762345678" },
      {
        reason: "Przesyłka 520000011395200025754311",
        saved: "Przesyłka 520000011395200025754311",
      },
      {
        reason:
          "invalid_grant: Invalid refresh token: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJl",
        saved: "invalid_grant: Invalid refresh token: [token]",
      },
      {
        reason: "Zamówienie 29f4a6b0-1c2d-4e5f-8a9b-0c1d2e3f4a5b nie istnieje",
        saved: "Zamówienie 29f4a6b0-1c2d-4e5f-8a9b-0c1d2e3f4a5b nie istnieje",
      },
    ];
    for (const { reason, saved } of cases)
      expect(sanitizeReason(reason), reason).toBe(saved);
  });

  it("keeps at most 300 characters", () => {
    const saved = sanitizeReason("Allegro nie odpowiada. ".repeat(50));
    expect(saved).toHaveLength(300);
    expect(saved.endsWith("…")).toBe(true);
  });
});
