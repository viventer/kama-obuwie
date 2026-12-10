import axios from "axios";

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
