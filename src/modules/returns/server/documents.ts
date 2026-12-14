import "server-only";

import type { z } from "zod";
import { getCurrentDateTimeInPoland } from "@/lib/datetime";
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

/** `value` of an item is the refund for the whole line, not for one piece. */
export function refundDocumentHtml(items: RefundDocumentItem[]): string {
  let totalBrutto = 0;
  let totalVat = 0;
  let totalNetto = 0;

  const tableRows = items
    .map((item, i) => {
      const wartoscBrutto = Number(item.value);
      const cenaJednostkowa = wartoscBrutto / item.quantity;
      const vat = +(wartoscBrutto * 0.23).toFixed(2);
      const netto = +(wartoscBrutto - vat).toFixed(2);
      totalBrutto += wartoscBrutto;
      totalVat += vat;
      totalNetto += netto;

      return `
        <tr>
          <td>${i + 1}</td>
          <td></td>
          <td>${item.quantity}</td>
          <td>${cenaJednostkowa.toFixed(2)} zł</td>
          <td>${wartoscBrutto.toFixed(2)} zł</td>
          <td>23%</td>
          <td>${vat.toFixed(2)} zł</td>
          <td>${netto.toFixed(2)} zł</td>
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
    <div><strong>Łączna wartość protokołu: ${totalBrutto.toFixed(
      2,
    )} zł</strong></div>
    <div>Zmniejszenie sprzedaży brutto: ${totalBrutto.toFixed(2)} zł</div>
    <div>Zmniejszenie kwoty podatku PTU: ${totalVat.toFixed(2)} zł</div>
    <div>Zmniejszenie sprzedaży netto: ${totalNetto.toFixed(2)} zł</div>
  </div>
  
  <div class="form-fields">
    <div>Załączono paragon nr: <span class="underline">&nbsp;</span></div>
    <div>Przyczyna anulowania paragonu: zwrot allegro</div>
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
