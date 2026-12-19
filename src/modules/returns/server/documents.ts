import "server-only";

import type { z } from "zod";
import { getCurrentDateTimeInPoland } from "@/lib/datetime";
import { toGrosze } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import type { RefundDocumentItemSchema } from "@/modules/orders/schemas";
import { reasonTranslations } from "@/modules/returns/constants";
import type { ReturnFormItem } from "../schemas";

export type RefundDocumentItem = z.infer<typeof RefundDocumentItemSchema>;

const SELLER = {
  companyName: "Anna Kamińska KAM-A",
  nip: "8681255945",
  street: "Hala Targowa Gazaris box nr 39",
  city: "Bochnia",
  zipCode: "32-700",
  country: "Polska",
};

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

/** Buyers write some of these texts, and the page is rendered by a browser on the server. */
const escapeHtml = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ENTITIES[char]);

/** In grosze. The gross amount holds the 23% tax, so it is 23/123 of it. */
export const vatOf = (gross: number): number => Math.round((gross * 23) / 123);

const zloty = (grosze: number): string => (grosze / 100).toFixed(2);

/**
 * `value` of an item is the refund for the whole line, not for one piece. The document of an Allegro refund leaves the
 * names empty, as before. The one of a store return needs them: a line can be the delivery or a changed amount.
 */
export function refundDocumentHtml(
  items: RefundDocumentItem[],
  source: "ALLEGRO" | "SHOP",
): string {
  let totalGross = 0;
  let totalVat = 0;

  const tableRows = items
    .map(({ name, quantity, value }, i) => {
      const gross = toGrosze(value);
      const vat = vatOf(gross);
      totalGross += gross;
      totalVat += vat;

      return `
        <tr>
          <td>${i + 1}</td>
          <td>${source === "SHOP" ? escapeHtml(name) : ""}</td>
          <td>${quantity}</td>
          <td>${zloty(gross / quantity)} zł</td>
          <td>${zloty(gross)} zł</td>
          <td>23%</td>
          <td>${zloty(vat)} zł</td>
          <td>${zloty(gross - vat)} zł</td>
        </tr>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Protokół anulowania sprzedaży</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      margin: 20px;
      line-height: 1.3;
      color: #000;
      font-size: 10px;
    }
    .header {
      text-align: center;
      font-size: 12px;
      font-weight: bold;
      margin-bottom: 15px;
      text-transform: uppercase;
    }
    .location-date {
      display: flex;
      justify-content: space-between;
      margin-bottom: 15px;
      font-size: 10px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 15px;
      font-size: 9px;
    }
    th, td {
      border: 1px solid #000;
      padding: 4px;
      text-align: left;
    }
    th {
      background-color: #f5f5f5;
      font-weight: bold;
      text-align: center;
      font-size: 8px;
    }
    td {
      text-align: center;
    }
    td:nth-child(2) {
      text-align: left;
    }
    .summary {
      margin: 15px 0;
      font-size: 10px;
    }
    .summary div {
      margin: 3px 0;
    }
    .form-fields {
      margin-top: 15px;
      font-size: 10px;
    }
    .form-fields div {
      margin: 10px 0;
    }
    .underline {
      border-bottom: 1px solid #000;
      display: inline-block;
      min-width: 150px;
    }
    .signature-line {
      border-bottom: 1px solid #000;
      display: inline-block;
      min-width: 200px;
    }
  </style>
</head>
<body>
  <div class="header">
    Protokół anulowania sprzedaży z kasy fiskalnej
  </div>
  
  <div class="location-date">
    <div>Miejscowość: Bochnia</div>
    <div>Data: ${formatDate(getCurrentDateTimeInPoland())}</div>
  </div>
  
  <table>
    <thead>
      <tr>
        <th>Lp.</th>
        <th>Nazwa towaru</th>
        <th>Ilość</th>
        <th>Cena jednostkowa brutto</th>
        <th>Wartość brutto</th>
        <th>Stawka VAT</th>
        <th>Kwota VAT</th>
        <th>Wartość netto</th>
      </tr>
    </thead>
    <tbody>
      ${tableRows}
    </tbody>
  </table>
  
  <div class="summary">
    <div><strong>Łączna wartość protokołu: ${zloty(totalGross)} zł</strong></div>
    <div>Zmniejszenie sprzedaży brutto: ${zloty(totalGross)} zł</div>
    <div>Zmniejszenie kwoty podatku PTU: ${zloty(totalVat)} zł</div>
    <div>Zmniejszenie sprzedaży netto: ${zloty(totalGross - totalVat)} zł</div>
  </div>
  
  <div class="form-fields">
    <div>Załączono paragon nr: <span class="underline">&nbsp;</span></div>
    <div>Przyczyna anulowania paragonu: ${source === "SHOP" ? "zwrot ze sklepu internetowego" : "zwrot allegro"}</div>
    <div style="margin-top: 30px;">
      Imię i nazwisko oraz podpis osoby sporządzającej protokół: <span class="signature-line">&nbsp;</span>
    </div>
  </div>
</body>
</html>`;
}

export function returnFormHtml({
  items,
  orderDate,
  buyer,
}: {
  items: ReturnFormItem[];
  orderDate: string;
  buyer: {
    name: string;
    allegroLogin: string;
    street: string;
    city: string;
    zipCode: string;
    country: string;
  };
}): string {
  const total = items.reduce(
    (sum, item) => sum + parseFloat(item.price.amount),
    0,
  );
  const itemsRows = items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td>${reasonTranslations[item.reason?.type ?? "NONE"] ?? "Nie podano"}</td>
          <td>${item.quantity}</td>
          <td>${item.price.amount} PLN</td>
        </tr>
      `,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Oświadczenie o odstąpieniu od umowy</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      margin: 30px;
      line-height: 1.4;
      color: #000;
      font-size: 11px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 20px;
    }
    .logo {
      font-size: 24px;
      font-weight: bold;
      color: #ff6600;
    }
    .date {
      text-align: right;
      font-size: 10px;
    }
    .seller-info {
      margin-bottom: 20px;
      font-size: 10px;
    }
    .title {
      text-align: center;
      font-size: 14px;
      font-weight: bold;
      margin: 20px 0;
    }
    .content {
      margin: 15px 0;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 15px 0;
      font-size: 10px;
    }
    .items-table th,
    .items-table td {
      border: 1px solid #000;
      padding: 6px;
      text-align: left;
    }
    .items-table th {
      background-color: #f5f5f5;
      font-weight: bold;
      text-align: center;
    }
    .summary {
      margin: 15px 0;
      font-size: 11px;
    }
    .buyer-info {
      margin: 20px 0;
    }
    .signature-section {
      margin-top: 40px;
      font-size: 10px;
    }
    .note {
      margin-top: 20px;
      font-size: 9px;
      font-style: italic;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="seller-info">
        <strong>Dane sprzedawcy</strong><br>
        <strong>nazwa firmy:</strong><br>
        ${SELLER.companyName}<br>
        <strong>NIP:</strong><br>
        ${SELLER.nip}<br>
        <strong>adres:</strong><br>
        ${SELLER.street}<br>
        ${SELLER.city} ${SELLER.zipCode}<br>
        ${SELLER.country}
      </div>
    </div>
    <div>
      <div class="logo">allegro</div>
      <div class="date">Data: ${formatDate(getCurrentDateTimeInPoland())}</div>
    </div>
  </div>

  <div class="title">
    Oświadczenie o odstąpieniu od umowy zawartej na odległość
  </div>

  <div class="content">
    Oświadczam, że zgodnie z obowiązującymi przepisami prawa odstępuję od umowy sprzedaży następujących towarów:
  </div>

  <table class="items-table">
    <thead>
      <tr>
        <th>Przedmiot (numer oferty)</th>
        <th>Powód odstąpienia</th>
        <th>Sztuk</th>
        <th>Cena</th>
      </tr>
    </thead>
    <tbody>
      ${itemsRows}
    </tbody>
  </table>

  <div class="summary">
    <strong>Razem</strong>
    <span style="float: right;">${total.toFixed(2)} PLN</span>
  </div>

  <div class="buyer-info">
    <strong>Dane kupującego:</strong><br>
    ${escapeHtml(buyer.name)}<br>
    Client: ${escapeHtml(buyer.allegroLogin)}<br>
    ${escapeHtml(buyer.street)}<br>
    ${escapeHtml(buyer.city)} ${escapeHtml(buyer.zipCode)}<br>
    ${buyer.country}
  </div>

  <div class="summary">
    <strong>data zakupu:</strong> ${formatDate(orderDate)}<br>
  </div>

  <div class="note">
    Zwrot pieniędzy nastąpi na rachunek wykorzystany przy płatności za zamówienie.
  </div>

</body>
</html>`;
}
