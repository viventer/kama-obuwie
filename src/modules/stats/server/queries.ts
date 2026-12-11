import "server-only";

import {
  FieldPath,
  type QueryDocumentSnapshot,
} from "firebase-admin/firestore";
import { z } from "zod";
import {
  addCalendarDays,
  getCurrentDateTimeInPoland,
  getPolandDateString,
} from "@/lib/datetime";
import type { Order } from "@/modules/orders/schemas";
import { getAllegroReturns } from "@/modules/returns/server/returns";
import { requireUser } from "@/server/auth/guards";
import { logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  countReturnBuckets,
  emptyChannel,
  emptyReturnBuckets,
  ORDER_STATUS_WIDGETS,
  type OrderStatusCount,
  PRODUCT_STAGE_WIDGETS,
  type ProductStageCount,
  type ReturnBucketCount,
  type SalesChannelTotals,
  type SalesDailyPoint,
} from "../sales";

const salesWindowSchema = z.union([z.literal(7), z.literal(30)]);

export type SalesDailyResult = {
  today: string;
  points: SalesDailyPoint[];
};

export type OrderStatusCountsResult = {
  counts: OrderStatusCount[];
  error: string | null;
};

export type ReturnsStatusCountsResult = {
  buckets: ReturnBucketCount[];
  error: string | null;
};

function normalizeChannel(value: unknown): SalesChannelTotals {
  const channel = (value ?? {}) as Partial<SalesChannelTotals>;
  return {
    revenue: channel.revenue ?? 0,
    cogs: channel.cogs ?? 0,
    orders: channel.orders ?? 0,
    cogsEstimatedOrders: channel.cogsEstimatedOrders ?? 0,
  };
}

function firestoreErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Nie udało się pobrać danych.";
}

export async function getSalesDaily(
  days: 7 | 30 = 30,
): Promise<SalesDailyResult> {
  await requireUser();

  const windowDays = salesWindowSchema.parse(days);
  const today = getPolandDateString();
  const from = addCalendarDays(today, -windowDays);

  const snapshot = await adminDB
    .collection("salesDaily")
    .where(FieldPath.documentId(), ">=", from)
    .where(FieldPath.documentId(), "<=", today)
    .get();

  const byDate = new Map<string, SalesDailyPoint>();
  for (const doc of snapshot.docs) {
    const data = doc.data();
    byDate.set(doc.id, {
      date: doc.id,
      DTC: normalizeChannel(data.DTC),
      AL1: normalizeChannel(data.AL1),
      AL2: normalizeChannel(data.AL2),
    });
  }

  const points: SalesDailyPoint[] = [];
  for (let offset = windowDays; offset >= 0; offset -= 1) {
    const date = addCalendarDays(today, -offset);
    points.push(
      byDate.get(date) ?? {
        date,
        DTC: emptyChannel(),
        AL1: emptyChannel(),
        AL2: emptyChannel(),
      },
    );
  }

  return { today, points };
}

async function countOrders(
  status: string,
  channel: "dtc" | "allegro",
): Promise<number> {
  let query: FirebaseFirestore.Query = adminDB
    .collection("orders")
    .where("fulfillment.status", "==", status);

  query =
    channel === "dtc"
      ? query.where("salesChannel", "==", "DTC")
      : query.where("salesChannel", "in", ["AL1", "AL2"]);

  const snapshot = await query.count().get();
  return snapshot.data().count;
}

export async function getOrderStatusCounts(): Promise<OrderStatusCountsResult> {
  await requireUser();

  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  try {
    const [openCounts, recentSnapshot] = await Promise.all([
      Promise.all(
        ORDER_STATUS_WIDGETS.filter((widget) => !widget.windowHours).map(
          async (widget) => {
            const [dtc, allegro] = await Promise.all([
              countOrders(widget.status, "dtc"),
              countOrders(widget.status, "allegro"),
            ]);
            return {
              status: widget.status,
              label: widget.label,
              dtc,
              allegro,
            };
          },
        ),
      ),
      // Samo statusChangedAt ma indeks jednopolowy. Złożony indeks
      // status + kanał + data nie jest potrzebny — okno 24h jest małe.
      adminDB
        .collection("orders")
        .where("statusChangedAt", ">=", cutoff)
        .select("fulfillment.status", "salesChannel")
        .get(),
    ]);

    const recent: Record<
      "SENT" | "CANCELLED",
      { dtc: number; allegro: number }
    > = {
      SENT: { dtc: 0, allegro: 0 },
      CANCELLED: { dtc: 0, allegro: 0 },
    };

    for (const doc of recentSnapshot.docs) {
      const data = doc.data();
      const status = data.fulfillment?.status as string | undefined;
      const channel = data.salesChannel as string | undefined;
      if (status !== "SENT" && status !== "CANCELLED") continue;

      if (channel === "DTC") recent[status].dtc += 1;
      else if (channel === "AL1" || channel === "AL2")
        recent[status].allegro += 1;
    }

    const counts = ORDER_STATUS_WIDGETS.map((widget) => {
      if (widget.status === "SENT" || widget.status === "CANCELLED") {
        return {
          status: widget.status,
          label: widget.label,
          dtc: recent[widget.status].dtc,
          allegro: recent[widget.status].allegro,
        };
      }

      const open = openCounts.find((count) => count.status === widget.status);
      return {
        status: widget.status,
        label: widget.label,
        dtc: open?.dtc ?? 0,
        allegro: open?.allegro ?? 0,
      };
    });

    return { counts, error: null };
  } catch (error) {
    logError("stats.getOrderStatusCounts", error);
    return {
      counts: ORDER_STATUS_WIDGETS.map((widget) => ({
        status: widget.status,
        label: widget.label,
        dtc: 0,
        allegro: 0,
      })),
      error: firestoreErrorMessage(error),
    };
  }
}

export async function getProductStageCounts(): Promise<ProductStageCount[]> {
  await requireUser();

  return Promise.all(
    PRODUCT_STAGE_WIDGETS.map(async (widget) => {
      const snapshot = await adminDB
        .collection("products")
        .where("creationStage", "==", widget.stage)
        .count()
        .get();

      return {
        stage: widget.stage,
        label: widget.label,
        count: snapshot.data().count,
      };
    }),
  );
}

export async function getReturnsStatusCounts(): Promise<ReturnsStatusCountsResult> {
  await requireUser();

  try {
    const response = await getAllegroReturns();
    if (!response) {
      return {
        buckets: emptyReturnBuckets(),
        error: "Nie udało się pobrać zwrotów z Allegro.",
      };
    }

    return {
      buckets: countReturnBuckets(response.AL1.map((item) => item.status)),
      error: null,
    };
  } catch (error) {
    logError("stats.getReturnsStatusCounts", error);
    return {
      buckets: emptyReturnBuckets(),
      error: firestoreErrorMessage(error),
    };
  }
}

const MAX_CUSTOMERS = 5000;
const BATCH_SIZE = 1000;
const CSV_HEADER = "First Name,Last Name,Country,Zip,Email,Phone";

type OrderCustomerFields = Pick<Order, "buyer" | "delivery">;

type AllegroCustomerRow = {
  firstName: string;
  lastName: string;
  zip: string;
  email: string;
  phone: string;
};

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function toCsv(rows: AllegroCustomerRow[]): string {
  const lines = [
    CSV_HEADER,
    ...rows.map((row) =>
      [row.firstName, row.lastName, "PL", row.zip, row.email, row.phone]
        .map(escapeCsvField)
        .join(","),
    ),
  ];

  return `\uFEFF${lines.join("\r\n")}`;
}

function mapOrderToRow(data: OrderCustomerFields): AllegroCustomerRow | null {
  const buyer = data.buyer;
  const email = buyer?.email?.trim();
  if (!buyer || !email) {
    return null;
  }

  const address = data.delivery?.address;
  const pickupAddress = data.delivery?.pickupPoint?.address;

  return {
    firstName: buyer.firstName ?? address?.firstName ?? "",
    lastName: buyer.lastName ?? address?.lastName ?? "",
    zip: address?.zipCode ?? pickupAddress?.zipCode ?? "",
    email,
    phone: buyer.phoneNumber ?? address?.phoneNumber ?? "",
  };
}

export async function getAllegroCustomersCsv() {
  await requireUser();

  const seenEmails = new Set<string>();
  const customers: AllegroCustomerRow[] = [];
  let lastDoc: QueryDocumentSnapshot | undefined;

  while (customers.length < MAX_CUSTOMERS) {
    let query = adminDB
      .collection("orders")
      .where("salesChannel", "==", "AL1")
      .select("buyer", "delivery")
      .limit(BATCH_SIZE);

    if (lastDoc) {
      query = query.startAfter(lastDoc);
    }

    const snapshot = await query.get();
    if (snapshot.empty) {
      break;
    }

    for (const doc of snapshot.docs) {
      const row = mapOrderToRow(doc.data() as OrderCustomerFields);
      if (!row) {
        continue;
      }

      const emailKey = row.email.toLowerCase();
      if (seenEmails.has(emailKey)) {
        continue;
      }

      seenEmails.add(emailKey);
      customers.push(row);

      if (customers.length >= MAX_CUSTOMERS) {
        break;
      }
    }

    lastDoc = snapshot.docs[snapshot.docs.length - 1];
    if (snapshot.size < BATCH_SIZE) {
      break;
    }
  }

  const date = getCurrentDateTimeInPoland().slice(0, 10);

  return {
    csv: toCsv(customers),
    filename: `allegro-klienci-${date}.csv`,
    count: customers.length,
  };
}
