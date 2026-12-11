export interface SalesChannelDay {
  revenue: number;
  cogs: number;
  orders: number;
  cogsEstimatedOrders: number;
}

/** The DTC bucket of salesDaily; amounts in grosze. No document → null. */
export async function readDtcSalesDay(
  day: string,
): Promise<SalesChannelDay | null> {
  const { adminDB } = await import("@/firebase/firebaseAdmin");
  const snap = await adminDB.collection("salesDaily").doc(day).get();
  if (!snap.exists) return null;
  const dtc = snap.get("DTC") as Partial<SalesChannelDay> | undefined;
  return {
    revenue: Number(dtc?.revenue ?? 0),
    cogs: Number(dtc?.cogs ?? 0),
    orders: Number(dtc?.orders ?? 0),
    cogsEstimatedOrders: Number(dtc?.cogsEstimatedOrders ?? 0),
  };
}
