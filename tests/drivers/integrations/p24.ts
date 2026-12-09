import axios from "axios";

/** GET /testAccess sandboksa Przelewy24. Jedno z dwóch wywołań sieciowych kroku 1.1e. */
export async function p24TestAccess(): Promise<boolean> {
  const base = process.env.NEXT_PUBLIC_P24_API_BASE_URL;
  const merchantId = process.env.P24_MERCHANT_ID;
  const apiKey = process.env.P24_API_KEY;
  if (!base || !merchantId || !apiKey) throw new Error("Brak kluczy P24 w env sandboxu");

  try {
    const response = await axios.get(`${base.replace(/\/$/, "")}/testAccess`, {
      headers: { Authorization: `Basic ${Buffer.from(`${merchantId}:${apiKey}`).toString("base64")}` },
      timeout: 20_000,
    });
    return response.data?.data === true;
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    throw new Error(`P24 testAccess nie powiódł się${status ? ` (HTTP ${status})` : ""}`);
  }
}
