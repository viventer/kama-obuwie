import axios from "axios";
import { getSingleAllegroHeaders } from "@/server-actions/allegro/global";
import { getAllegroUserAccessTokens } from "@/server-actions/allegro/auth";

/** Nazwy pól AL1 w emulatorze. Wartości tokenu nie wracają do testu. */
export async function leasedAl1FieldNames(): Promise<string[]> {
  const { adminDB } = await import("@/firebase/firebaseAdmin");
  const snapshot = await adminDB.collection("allegroAuthData").doc("tokens").get();
  const stored: unknown = snapshot.data()?.AL1;
  if (!stored || typeof stored !== "object") return [];
  return Object.keys(stored).sort();
}

/** GET /me Allegro z tokenem, który aplikacja czyta z dzierżawy. Drugie wywołanie sieciowe kroku 1.1e. */
export async function allegroCurrentLogin(): Promise<string> {
  const { AL1 } = await getAllegroUserAccessTokens();
  const base = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL;
  if (!AL1 || !base) throw new Error("Brak dzierżawionego tokenu AL1 albo adresu API Allegro");

  try {
    const response = await axios.get(`${base.replace(/\/$/, "")}/me`, {
      headers: getSingleAllegroHeaders(AL1),
      timeout: 20_000,
    });
    const login: unknown = response.data?.login;
    if (typeof login !== "string" || login.length === 0) throw new Error("GET /me nie zwróciło loginu");
    return login;
  } catch (error) {
    if (error instanceof Error && error.message === "GET /me nie zwróciło loginu") throw error;
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    throw new Error(`Allegro GET /me nie powiodło się${status ? ` (HTTP ${status})` : ""}`);
  }
}
