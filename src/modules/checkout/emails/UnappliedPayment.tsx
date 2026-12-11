import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Text,
} from "@react-email/components";
import { publicEnv } from "@/lib/public-env";
import { orderStatusTranslations } from "@/modules/orders/constants";

export type UnappliedPaymentReason =
  | "second payment"
  | "order not unpaid"
  | "wrong amount";

const reasonTexts: Record<UnappliedPaymentReason, string> = {
  "second payment": "Klient zapłacił za to zamówienie drugi raz.",
  "order not unpaid":
    "Wpłata przyszła do zamówienia, które nie czekało już na płatność.",
  "wrong amount":
    "Wpłacona kwota nie zgadza się z kwotą zamówienia. Zamówienie pozostaje nieopłacone.",
};

// The panel has one list per status and no page for a single order.
const panelLists: Record<string, string> = {
  NEW: "new",
  PROCESSING: "processing",
  READY_FOR_SHIPMENT: "ready-for-shipment",
  SENT: "sent",
  CANCELLED: "cancelled",
};

const formatAmount = (grosze: number) =>
  `${(grosze / 100).toFixed(2).replace(".", ",")} zł`;

/** An e-mail to the shop, not to the customer. */
export default function UnappliedPayment({
  reason,
  orderId,
  orderNumber,
  orderStatus = "",
  amountReceived,
  amountDue,
  p24OrderId,
}: {
  reason: UnappliedPaymentReason;
  orderId: string;
  orderNumber: string;
  orderStatus?: string;
  /** In grosz, like `amountDue`. */
  amountReceived: number;
  amountDue: number;
  /** Transaction number at P24. */
  p24OrderId: number;
}) {
  const panelList = panelLists[orderStatus];
  const facts = [
    ["Zamówienie", `#${orderNumber}`],
    ["Status zamówienia", orderStatusTranslations[orderStatus] ?? "brak"],
    ["Kwota otrzymana", formatAmount(amountReceived)],
    ["Kwota do zapłaty za zamówienie", formatAmount(amountDue)],
    ["Numer transakcji Przelewy24", String(p24OrderId)],
  ];

  return (
    <Html lang="pl">
      <Head />
      <Body style={{ fontFamily: "arial, sans-serif", color: "#1b1f22" }}>
        <Container>
          <Heading as="h2">Wpłata do wyjaśnienia</Heading>
          <Text>{reasonTexts[reason]}</Text>
          {facts.map(([label, value]) => (
            <Text key={label} style={{ margin: "4px 0" }}>
              {label}: <strong>{value}</strong>
            </Text>
          ))}
          <Text>
            <strong>Co zrobić:</strong> sprawdź zamówienie, a potem zwróć tę
            wpłatę w panelu Przelewy24 (znajdź transakcję po numerze). Sklep nie
            robi tego zwrotu automatycznie.
          </Text>
          {panelList && (
            <Text>
              <Link
                href={`${publicEnv.baseUrl}/admin-panel/orders/${panelList}`}
              >
                Lista w panelu
              </Link>{" "}
              (wyszukaj #{orderNumber})
            </Text>
          )}
          <Text>
            <Link href={`${publicEnv.baseUrl}/order/details/${orderId}`}>
              Szczegóły zamówienia
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
