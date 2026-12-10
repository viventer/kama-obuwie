import axios from "axios";
import { assertOwnSandboxPrefix } from "./ids";

const SANDBOX_WIDGET_HOST = "https://sandbox-easy-geowidget.easypack24.net";
const SANDBOX_TOKEN_ISSUER = "sandbox-login.inpost.pl";

type Shipx = { base: string; token: string; organizationId: string };

type InpostShipmentBody = {
  id: number;
  status: string;
  tracking_number?: string;
  reference?: string;
  offers?: { id: number; status?: string }[];
};

function redact(text: string): string {
  return text.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[jwt]").slice(0, 300);
}

function inpostFailure(error: unknown, what: string): Error {
  if (error instanceof Error && error.message.startsWith(what)) return error;
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  const data = axios.isAxiosError(error) ? error.response?.data : undefined;
  const body = typeof data === "string" ? data : data ? JSON.stringify(data) : "";
  const detail = body ? redact(body) : "";
  return new Error(`${what}${status ? ` (HTTP ${status})` : ""}${detail ? `: ${detail}` : ""}`);
}

function shipx(): Shipx {
  const base = process.env.NEXT_PUBLIC_INPOST_API_BASE_URL?.replace(/\/$/, "") ?? "";
  const organizationId = process.env.NEXT_PUBLIC_INPOST_ORGANIZATION_ID ?? "";
  const token = process.env.INPOST_API_SHIPX ?? "";
  if (!base || !organizationId || !token) throw new Error("Brak kluczy InPost ShipX w env sandboxu");
  if (!/sandbox/i.test(base)) {
    throw new Error("Zatrzymano wywołanie ShipX: NEXT_PUBLIC_INPOST_API_BASE_URL nie zawiera sandbox");
  }
  return { base, token, organizationId };
}

function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

function tokenIssuer(token: string): string {
  const payload = token.split(".")[1];
  if (!payload) return "";
  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const iss = parsed && typeof parsed === "object" ? (parsed as { iss?: unknown }).iss : undefined;
    return typeof iss === "string" ? iss : "";
  } catch {
    return "";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Odczyt organizacji ShipX. Nie tworzy przesyłki. */
export async function inpostOrganizationId(): Promise<string> {
  const base = process.env.NEXT_PUBLIC_INPOST_API_BASE_URL;
  const organizationId = process.env.NEXT_PUBLIC_INPOST_ORGANIZATION_ID;
  const token = process.env.INPOST_API_SHIPX;
  if (!base || !organizationId || !token) throw new Error("Brak kluczy InPost ShipX w env sandboxu");

  try {
    const response = await axios.get(
      `${base.replace(/\/$/, "")}/v1/organizations/${encodeURIComponent(organizationId)}`,
      { headers: { Authorization: `Bearer ${token}` }, timeout: 20_000 },
    );
    const id: unknown = response.data?.id;
    if (id == null || String(id).length === 0) throw new Error("InPost nie zwróciło id organizacji");
    return String(id);
  } catch (error) {
    if (error instanceof Error && error.message === "InPost nie zwróciło id organizacji") throw error;
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    throw new Error(`InPost odczyt organizacji nie powiódł się${status ? ` (HTTP ${status})` : ""}`);
  }
}

export type InpostGeowidgetAcceptance = {
  pointsStatus: number;
  pointName: string;
  widgetStatus: number;
};

/**
 * Ten sam token, który trasa `/api/inpost/geowidget/token` oddaje widgetowi.
 * Dokument iframe odpowiada 200 także na zły token, więc przyjęcie sprawdza API punktów
 * (zakres tokenu to api:apipoints) na hoście sandboxu.
 */
export async function inpostGeowidgetAcceptance(): Promise<InpostGeowidgetAcceptance> {
  const token = process.env.INPOST_GEOWIDGET;
  if (!token) throw new Error("Brak INPOST_GEOWIDGET");
  const issuer = tokenIssuer(token);
  if (!issuer.includes(SANDBOX_TOKEN_ISSUER)) {
    throw new Error("Zatrzymano geowidget: wystawca tokenu nie jest sandboxem InPost");
  }
  const { base } = shipx();

  let widgetStatus: number;
  try {
    const widget = await axios.get(`${SANDBOX_WIDGET_HOST}/index.html`, {
      params: { token, configname: "parcelcollect", language: "pl", origin: "http://127.0.0.1" },
      timeout: 20_000,
      maxRedirects: 0,
      validateStatus: () => true,
    });
    widgetStatus = widget.status;
  } catch (error) {
    throw inpostFailure(error, "Geowidget sandboxu nie odpowiedział");
  }
  if (widgetStatus === 401) throw new Error("Geowidget sandboxu odrzucił token (HTTP 401)");

  let pointsStatus: number;
  let pointName = "";
  try {
    const points = await axios.get(`${base}/v1/points`, {
      headers: bearer(token),
      params: { per_page: 1 },
      timeout: 20_000,
      validateStatus: () => true,
    });
    pointsStatus = points.status;
    const name: unknown = Array.isArray(points.data?.items) ? points.data.items[0]?.name : undefined;
    if (typeof name === "string") pointName = name;
  } catch (error) {
    throw inpostFailure(error, "API punktów InPost nie odpowiedziało");
  }
  return { pointsStatus, pointName, widgetStatus };
}

export type InpostLabelRun = {
  shipmentId: number;
  reference: string;
  labelStatus: number;
  pdf: boolean;
  shipmentStatus: string;
  cancelled: boolean;
  cancelStatus: number;
};

const trackedShipmentIds: number[] = [];

export function inpostTrackedShipmentIds(): number[] {
  return [...trackedShipmentIds];
}

async function inpostSend<T>(config: Parameters<typeof axios.request>[0], what: string): Promise<T> {
  try {
    const response = await axios.request<T>({ timeout: 30_000, ...config });
    return response.data;
  } catch (error) {
    throw inpostFailure(error, what);
  }
}

async function sandboxLockerName(client: Shipx): Promise<string> {
  const response = await inpostSend<{ items?: { name?: string }[] }>(
    {
      method: "GET",
      url: `${client.base}/v1/points`,
      headers: bearer(client.token),
      params: { type: "parcel_locker", per_page: 1 },
    },
    "Odczyt paczkomatu InPost nie powiódł się",
  );
  const name = response.items?.[0]?.name;
  if (!name) throw new Error("Sandbox InPost nie zwrócił paczkomatu");
  return name;
}

/** Jedna przesyłka sandboxu, etykieta PDF i próba anulowania. Anulowanie po opłaceniu bywa odrzucane. */
export async function inpostCreateLabeledShipment(reference: string): Promise<InpostLabelRun> {
  const prefix = reference.match(/^(KT-\d{4}T\d{4}-[0-9a-f]{4}-)/)?.[1];
  if (!prefix) throw new Error("Referencja przesyłki musi zaczynać się od KT-<runId>- tego przebiegu");
  assertOwnSandboxPrefix(prefix);
  const client = shipx();
  const targetPoint = await sandboxLockerName(client);

  const created = await inpostSend<InpostShipmentBody>(
    {
      method: "POST",
      url: `${client.base}/v1/organizations/${encodeURIComponent(client.organizationId)}/shipments`,
      headers: { ...bearer(client.token), "Content-Type": "application/json" },
      data: {
        receiver: {
          email: "odbiorca.sandbox@example.com",
          phone: "500600701",
          first_name: "Anna",
          last_name: "Testowa",
        },
        parcels: [{ template: "small" }],
        custom_attributes: { target_point: targetPoint, sending_method: "dispatch_order" },
        service: "inpost_locker_standard",
        reference,
      },
    },
    "Utworzenie przesyłki InPost nie powiodło się",
  );
  if (!Number.isInteger(created.id)) throw new Error("InPost nie zwróciło id przesyłki");
  trackedShipmentIds.push(created.id);

  let shipment = created;
  let bought = false;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    shipment = await inpostSend<InpostShipmentBody>(
      { method: "GET", url: `${client.base}/v1/shipments/${created.id}`, headers: bearer(client.token) },
      "Odczyt przesyłki InPost nie powiódł się",
    );
    const offer = shipment.offers?.find((item) => item.status === "available" || item.status === "selected");
    if (!bought && offer && shipment.status !== "confirmed") {
      await inpostSend(
        {
          method: "POST",
          url: `${client.base}/v1/shipments/${created.id}/buy`,
          headers: { ...bearer(client.token), "Content-Type": "application/json" },
          data: { offer_id: offer.id },
        },
        "Opłacenie przesyłki InPost nie powiodło się",
      );
      bought = true;
    }
    if (shipment.status === "confirmed" || (shipment.tracking_number && shipment.tracking_number.length > 0)) break;
    if (attempt < 19) await sleep(3_000);
  }

  let labelStatus = 0;
  let pdf = false;
  try {
    const label = await axios.get<ArrayBuffer>(`${client.base}/v1/shipments/${created.id}/label`, {
      headers: bearer(client.token),
      params: { format: "pdf", type: "normal" },
      responseType: "arraybuffer",
      timeout: 30_000,
      validateStatus: () => true,
    });
    labelStatus = label.status;
    const body = Buffer.from(label.data);
    const contentType = String(label.headers["content-type"] ?? "");
    pdf = contentType.includes("pdf") || body.subarray(0, 4).toString("ascii") === "%PDF";
  } catch (error) {
    throw inpostFailure(error, "Pobranie etykiety InPost nie powiodło się");
  }

  const cancel = await inpostCancelShipment(created.id);
  return {
    shipmentId: created.id,
    reference,
    labelStatus,
    pdf,
    shipmentStatus: shipment.status,
    cancelled: cancel.cancelled,
    cancelStatus: cancel.status,
  };
}

export async function inpostCancelShipment(shipmentId: number): Promise<{ cancelled: boolean; status: number }> {
  const client = shipx();
  try {
    const response = await axios.delete(`${client.base}/v1/shipments/${shipmentId}`, {
      headers: bearer(client.token),
      timeout: 20_000,
      validateStatus: () => true,
    });
    return { cancelled: response.status === 204 || response.status === 200, status: response.status };
  } catch (error) {
    throw inpostFailure(error, "Anulowanie przesyłki InPost nie powiodło się");
  }
}
