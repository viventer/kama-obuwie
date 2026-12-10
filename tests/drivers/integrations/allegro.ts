import { randomUUID } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import axios, { type AxiosRequestConfig } from "axios";
import { getSingleAllegroHeaders } from "@/server-actions/allegro/global";
import { getAllegroUserAccessTokens } from "@/server-actions/allegro/auth";
import { assertOwnSandboxPrefix } from "./ids";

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

type AllegroClient = { base: string; headers: ReturnType<typeof getSingleAllegroHeaders> };

const ownOffers: { id: string; name: string }[] = [];

async function allegroClient(): Promise<AllegroClient> {
  const { AL1 } = await getAllegroUserAccessTokens();
  const base = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL?.replace(/\/$/, "");
  if (!AL1 || !base) throw new Error("Brak dzierżawionego tokenu AL1 albo adresu API Allegro");
  return { base, headers: getSingleAllegroHeaders(AL1) };
}

function allegroFailure(error: unknown, what: string): Error {
  if (error instanceof Error && error.message.startsWith(what)) return error;
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  const errors = axios.isAxiosError(error) ? error.response?.data?.errors : undefined;
  const detail = Array.isArray(errors)
    ? errors
        .map((item: { path?: string; userMessage?: string; message?: string }) =>
          [item.path, item.userMessage || item.message].filter(Boolean).join(": "),
        )
        .filter(Boolean)
        .join("; ")
    : "";
  return new Error(`${what}${status ? ` (HTTP ${status})` : ""}${detail ? `: ${detail}` : ""}`);
}

async function allegroSend<T>(config: AxiosRequestConfig, what: string): Promise<T> {
  try {
    const response = await axios.request<T>({ timeout: 30_000, ...config });
    return response.data;
  } catch (error) {
    throw allegroFailure(error, what);
  }
}

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = crc32(Buffer.concat([Buffer.from(type), data]));
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([head, data, tail]);
}

/** Mały obrazek RGB, bez zewnętrznego hosta. */
function tinyPng(size = 64): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc(size * (1 + size * 3));
  for (let y = 0; y < size; y++) {
    const row = y * (1 + size * 3);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const i = row + 1 + x * 3;
      raw[i] = 32;
      raw[i + 1] = 96;
      raw[i + 2] = 140;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function slimParameters(params: unknown): { id: string; values?: string[]; valuesIds?: string[] }[] {
  if (!Array.isArray(params)) return [];
  const out: { id: string; values?: string[]; valuesIds?: string[] }[] = [];
  for (const raw of params) {
    if (!raw || typeof raw !== "object") continue;
    const param = raw as { id?: string; values?: unknown[]; valuesIds?: unknown[] };
    if (!param.id) continue;
    const valuesIds = Array.isArray(param.valuesIds) ? param.valuesIds.map(String).filter(Boolean) : [];
    const values = Array.isArray(param.values) ? param.values.map(String).filter(Boolean) : [];
    if (valuesIds.length > 0) out.push({ id: param.id, valuesIds });
    else if (values.length > 0) out.push({ id: param.id, values });
  }
  return out;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : undefined;
}

function offerName(offer: Record<string, unknown>): string {
  if (typeof offer.name === "string") return offer.name;
  const product = asRecord(asRecord(Array.isArray(offer.productSet) ? offer.productSet[0] : undefined)?.product);
  return typeof product?.name === "string" ? product.name : "";
}

function externalIdOf(offer: Record<string, unknown>): string {
  const external = asRecord(offer.external);
  return typeof external?.id === "string" ? external.id : "";
}

function isOwn(offer: Record<string, unknown>, prefix: string): boolean {
  return offerName(offer).startsWith(prefix) || externalIdOf(offer).startsWith(prefix);
}

async function uploadImage(client: AllegroClient): Promise<string> {
  const data = await allegroSend<{ location?: string }>(
    {
      method: "POST",
      url: `${client.base}/sale/images`,
      headers: { ...client.headers, "Content-Type": "image/png" },
      data: tinyPng(),
    },
    "Wysłanie obrazka oferty",
  );
  if (!data.location) throw new Error("Wysłanie obrazka oferty nie zwróciło adresu");
  return data.location;
}

async function templateOffer(client: AllegroClient): Promise<Record<string, unknown> | undefined> {
  const listed = await allegroSend<{ offers?: { id?: string; name?: string }[] }>(
    { method: "GET", url: `${client.base}/sale/offers`, headers: client.headers, params: { limit: 5 } },
    "Odczyt wzorca oferty",
  );
  const id = listed.offers?.find((offer) => offer.id && !String(offer.name ?? "").startsWith("KT-"))?.id;
  if (!id) return undefined;
  return allegroSend<Record<string, unknown>>(
    { method: "GET", url: `${client.base}/sale/product-offers/${id}`, headers: client.headers },
    "Odczyt wzorca oferty",
  );
}

function bodyFromTemplate(source: Record<string, unknown>, name: string, image: string): Record<string, unknown> {
  const set = asRecord(Array.isArray(source.productSet) ? source.productSet[0] : undefined);
  const product = asRecord(set?.product) ?? {};
  const productBody = {
    name,
    category: { id: asRecord(product.category)?.id },
    parameters: slimParameters(product.parameters),
    images: [image],
  };
  const item: Record<string, unknown> = { product: productBody, quantity: { value: 1 } };
  const producer = asRecord(set?.responsibleProducer);
  if (typeof producer?.id === "string") item.responsibleProducer = { type: "ID", id: producer.id };
  else if (producer?.type === "NAME" && typeof producer.name === "string") item.responsibleProducer = { type: "NAME", name: producer.name };
  const person = asRecord(set?.responsiblePerson);
  if (typeof person?.id === "string") item.responsiblePerson = { id: person.id };
  if (set?.safetyInformation) item.safetyInformation = set.safetyInformation;
  if (typeof set?.marketedBeforeGPSRObligation === "boolean") item.marketedBeforeGPSRObligation = set.marketedBeforeGPSRObligation;

  const delivery = asRecord(source.delivery);
  const rates = asRecord(delivery?.shippingRates);
  const afterSales = asRecord(source.afterSalesServices);
  const selling = asRecord(source.sellingMode);
  const price = asRecord(selling?.price);
  const stock = asRecord(source.stock);
  const payments = asRecord(source.payments);
  const sizeTable = asRecord(source.sizeTable);

  return {
    name,
    productSet: [item],
    sellingMode: { price: { amount: String(price?.amount ?? "10.00"), currency: "PLN" } },
    stock: { available: 1, unit: stock?.unit === "UNIT" || stock?.unit === "SET" ? stock.unit : "PAIR" },
    delivery: {
      handlingTime: delivery?.handlingTime ?? "PT24H",
      shippingRates: { id: rates?.id },
    },
    afterSalesServices: {
      returnPolicy: { id: asRecord(afterSales?.returnPolicy)?.id },
      impliedWarranty: { id: asRecord(afterSales?.impliedWarranty)?.id },
      ...(asRecord(afterSales?.warranty)?.id ? { warranty: { id: asRecord(afterSales?.warranty)?.id } } : {}),
    },
    ...(payments?.invoice ? { payments: { invoice: payments.invoice } } : {}),
    ...(source.taxSettings ? { taxSettings: source.taxSettings } : {}),
    ...(source.description ? { description: source.description } : {}),
    ...(typeof sizeTable?.id === "string" ? { sizeTable: { id: sizeTable.id } } : {}),
    images: Array.isArray(source.images) && source.images.length > 0 ? source.images : [image],
    external: { id: name.replace(/\s+/g, "-").slice(0, 100) },
    publication: { status: "INACTIVE", republish: false },
  };
}

async function firstId(client: AllegroClient, path: string, listKey: string): Promise<string> {
  const data = await allegroSend<Record<string, unknown>>(
    { method: "GET", url: `${client.base}${path}`, headers: client.headers },
    "Odczyt ustawień konta Allegro",
  );
  const list = data[listKey];
  const id = Array.isArray(list) ? asRecord(list[0])?.id : undefined;
  if (typeof id !== "string" || id.length === 0) throw new Error(`Odczyt ustawień konta Allegro: pusta lista ${listKey}`);
  return id;
}

async function leafCategory(client: AllegroClient): Promise<string> {
  const queue: (string | undefined)[] = [undefined];
  for (let fetches = 0; fetches < 12 && queue.length > 0; fetches++) {
    const parent = queue.shift();
    const data = await allegroSend<{ categories?: { id: string; leaf?: boolean }[] }>(
      {
        method: "GET",
        url: `${client.base}/sale/categories`,
        headers: client.headers,
        params: parent ? { "parent.id": parent } : {},
      },
      "Odczyt kategorii Allegro",
    );
    const categories = data.categories ?? [];
    const leaf = categories.find((category) => category.leaf);
    if (leaf) return leaf.id;
    for (const category of categories.slice(0, 2)) queue.push(category.id);
  }
  throw new Error("Odczyt kategorii Allegro nie znalazł kategorii liścia");
}

function filledParameters(parameters: unknown): { id: string; values?: string[]; valuesIds?: string[] }[] {
  if (!Array.isArray(parameters)) return [];
  const out: { id: string; values?: string[]; valuesIds?: string[] }[] = [];
  for (const raw of parameters) {
    const param = asRecord(raw);
    if (!param || typeof param.id !== "string") continue;
    const required = param.required === true || param.requiredForProduct === true;
    if (!required) continue;
    const dictionary = Array.isArray(param.dictionary) ? param.dictionary : [];
    const first = asRecord(dictionary[0]);
    if (typeof first?.id === "string") out.push({ id: param.id, valuesIds: [first.id] });
    else if (param.type === "integer" || param.type === "float") out.push({ id: param.id, values: ["1"] });
    else out.push({ id: param.id, values: ["test"] });
  }
  return out;
}

async function bodyFromAccount(client: AllegroClient, name: string, image: string): Promise<Record<string, unknown>> {
  const [shippingRateId, returnPolicyId, impliedWarrantyId, categoryId] = await Promise.all([
    firstId(client, "/sale/shipping-rates", "shippingRates"),
    firstId(client, "/after-sales-service-conditions/return-policies", "returnPolicies"),
    firstId(client, "/after-sales-service-conditions/implied-warranties", "impliedWarranties"),
    leafCategory(client),
  ]);
  const parameters = await allegroSend<{ parameters?: unknown[] }>(
    { method: "GET", url: `${client.base}/sale/categories/${categoryId}/parameters`, headers: client.headers },
    "Odczyt parametrów kategorii",
  );
  let producer: Record<string, unknown> | undefined;
  try {
    const producers = await allegroSend<{ responsibleProducers?: { id?: string }[] }>(
      { method: "GET", url: `${client.base}/sale/responsible-producers`, headers: client.headers },
      "Odczyt producentów",
    );
    if (producers.responsibleProducers?.[0]?.id) producer = { type: "ID", id: producers.responsibleProducers[0].id };
  } catch {
    producer = undefined;
  }
  return {
    name,
    productSet: [
      {
        product: { name, category: { id: categoryId }, parameters: filledParameters(parameters.parameters), images: [image] },
        quantity: { value: 1 },
        ...(producer ? { responsibleProducer: producer } : {}),
        safetyInformation: { type: "TEXT", description: "Produkt testowy sandboksa. Nie do sprzedaży." },
        marketedBeforeGPSRObligation: true,
      },
    ],
    sellingMode: { price: { amount: "10.00", currency: "PLN" } },
    stock: { available: 1, unit: "PAIR" },
    delivery: { handlingTime: "PT24H", shippingRates: { id: shippingRateId } },
    afterSalesServices: {
      returnPolicy: { id: returnPolicyId },
      impliedWarranty: { id: impliedWarrantyId },
    },
    payments: { invoice: "VAT" },
    images: [image],
    external: { id: name.replace(/\s+/g, "-").slice(0, 100) },
    publication: { status: "INACTIVE", republish: false },
  };
}

function productParameters(body: Record<string, unknown>): { id: string; values?: string[]; valuesIds?: string[] }[] {
  const set = asRecord(Array.isArray(body.productSet) ? body.productSet[0] : undefined);
  const product = asRecord(set?.product);
  return Array.isArray(product?.parameters) ? (product.parameters as { id: string }[]) : [];
}

/** Allegro odrzuca część parametrów w productSet i każe podać je przy ofercie. Przenosimy tylko te z komunikatu 422. */
function relocateRejectedParameters(body: Record<string, unknown>, message: string): Record<string, unknown> | undefined {
  const ids = [...message.matchAll(/Parametr `(\d+):[^`]+` nie powinien być wskazany w sekcji `productSet`/g)].map((match) => match[1]);
  if (ids.length === 0) return undefined;
  const next = structuredClone(body);
  const set = asRecord(Array.isArray(next.productSet) ? next.productSet[0] : undefined);
  const product = asRecord(set?.product);
  if (!product || !Array.isArray(product.parameters)) return undefined;
  const banned = new Set(ids);
  const moved = (product.parameters as { id: string }[]).filter((param) => banned.has(param.id));
  product.parameters = productParameters({ productSet: [set] }).filter((param) => !banned.has(param.id));
  const current = Array.isArray(next.parameters) ? next.parameters : [];
  next.parameters = [...current, ...moved];
  return next;
}

async function postOffer(client: AllegroClient, body: Record<string, unknown>): Promise<{ id?: string }> {
  let current = body;
  let last: Error | undefined;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      return await allegroSend<{ id?: string }>(
        { method: "POST", url: `${client.base}/sale/product-offers`, headers: client.headers, data: current },
        "Utworzenie oferty",
      );
    } catch (error) {
      last = error instanceof Error ? error : new Error("Utworzenie oferty");
      const repaired = relocateRejectedParameters(current, last.message);
      if (!repaired) break;
      current = repaired;
    }
  }
  throw last ?? new Error("Utworzenie oferty");
}

/** Tworzy jedną ofertę INACTIVE o nazwie z prefiksu tego przebiegu. Nie tyka pozostałych ofert konta. */
export async function allegroCreateOwnOffer(name: string): Promise<{ id: string; name: string }> {
  assertOwnSandboxPrefix(name);
  if (name.length < 12 || name.length > 75) throw new Error("Nazwa oferty musi mieć 12–75 znaków");
  const previous = ownOffers.find((offer) => offer.name === name);
  if (previous) return previous;
  const client = await allegroClient();
  const image = await uploadImage(client);
  const template = await templateOffer(client).catch(() => undefined);
  const body = template ? bodyFromTemplate(template, name, image) : await bodyFromAccount(client, name, image);
  const created = await postOffer(client, body);
  if (!created.id) throw new Error("Utworzenie oferty nie zwróciło id");
  ownOffers.push({ id: created.id, name });
  return { id: created.id, name };
}

async function readOffer(client: AllegroClient, id: string): Promise<Record<string, unknown>> {
  return allegroSend<Record<string, unknown>>(
    { method: "GET", url: `${client.base}/sale/product-offers/${id}`, headers: client.headers },
    "Odczyt oferty",
  );
}

function publicationStatus(offer: Record<string, unknown>): string {
  const publication = asRecord(offer.publication);
  return typeof publication?.status === "string" ? publication.status : "";
}

async function waitForStatus(client: AllegroClient, id: string, accepted: string[]): Promise<string> {
  let status = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    status = publicationStatus(await readOffer(client, id));
    if (accepted.includes(status)) return status;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return status;
}

function publicationLabel(action: "END" | "ACTIVATE"): string {
  return action === "END" ? "Zakończenie oferty" : "Aktywacja oferty";
}

const pendingCommands = new Map<string, { commandId: string; action: "END" | "ACTIVATE" }>();

/** PUT komendy publikacji. PATCH statusu nie zmienia publikacji, a POST kolekcji w sandboxie zwraca 404. */
async function runPublicationCommand(client: AllegroClient, id: string, action: "END" | "ACTIVATE"): Promise<"SUCCESS" | "EMPTY"> {
  const label = publicationLabel(action);
  const pending = pendingCommands.get(id);
  if (pending && pending.action !== action) await runPublicationCommand(client, id, pending.action);
  const current = pendingCommands.get(id);
  const commandId = current?.commandId ?? randomUUID();
  if (!current) {
    pendingCommands.set(id, { commandId, action });
    await allegroSend(
      {
        method: "PUT",
        url: `${client.base}/sale/offer-publication-commands/${commandId}`,
        headers: client.headers,
        data: {
          publication: { action },
          offerCriteria: [{ offers: [{ id }], type: "CONTAINS_OFFERS" }],
        },
      },
      label,
    );
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    const data = await allegroSend<{
      tasks?: { status?: string; errors?: { code?: string; userMessage?: string; message?: string }[] }[];
    }>(
      { method: "GET", url: `${client.base}/sale/offer-publication-commands/${commandId}/tasks`, headers: client.headers },
      label,
    );
    const task = data.tasks?.[0];
    if (!task?.status) {
      if (attempt >= 2) {
        pendingCommands.delete(id);
        return "EMPTY";
      }
      continue;
    }
    if (task.status === "NEW" || task.status === "IN_PROGRESS") continue;
    pendingCommands.delete(id);
    if (task.status === "SUCCESS") return "SUCCESS";
    const error = task.errors?.[0];
    throw new Error(`${label}: ${error?.userMessage || error?.message || task.status}`);
  }
  throw new Error(`${label}: komenda publikacji nie skończyła się`);
}

/**
 * Szkic INACTIVE nie podlega komendzie END („nieaktywną ofertę można usunąć”).
 * DELETE /sale/product-offers zwraca 405, a DELETE /sale/offers zdejmuje szkic.
 * Tylko po ponownym sprawdzeniu prefiksu.
 */
async function deleteInactiveOwnOffer(client: AllegroClient, id: string, prefix: string): Promise<void> {
  const offer = await readOffer(client, id);
  if (!isOwn(offer, prefix)) throw new Error("Odmowa usunięcia oferty spoza prefiksu tego przebiegu");
  if (publicationStatus(offer) !== "INACTIVE") throw new Error("Usuwany jest tylko nieaktywny szkic z tego przebiegu");
  const { "Content-Type": _contentType, ...headers } = client.headers;
  await allegroSend(
    { method: "DELETE", url: `${client.base}/sale/offers/${id}`, headers },
    "Usunięcie szkicu oferty",
  );
  try {
    await readOffer(client, id);
  } catch (error) {
    if (error instanceof Error && error.message.includes("HTTP 404")) return;
    throw error;
  }
  throw new Error("Szkic oferty nadal istnieje po usunięciu");
}

async function endActiveOffer(client: AllegroClient, id: string): Promise<void> {
  const ended = await runPublicationCommand(client, id, "END");
  if (ended !== "SUCCESS") throw new Error("Zakończenie oferty: komenda nie objęła oferty");
  const status = await waitForStatus(client, id, ["ENDED"]);
  if (status !== "ENDED") throw new Error(`Zakończenie oferty zostawiło status ${status || "brak"}`);
}

/**
 * Kończy wyłącznie oferty zapisane w tym procesie, których nazwa lub external.id
 * zaczyna się od prefiksu przebiegu. Sandbox nie pozwala ich usuwać.
 */
export async function allegroEndOwnOffers(prefix: string): Promise<string[]> {
  assertOwnSandboxPrefix(prefix);
  const client = await allegroClient();
  const ended: string[] = [];
  for (const own of ownOffers) {
    if (!own.name.startsWith(prefix)) continue;
    let offer: Record<string, unknown>;
    try {
      offer = await readOffer(client, own.id);
    } catch (error) {
      if (error instanceof Error && error.message.includes("HTTP 404")) {
        ended.push(own.id);
        continue;
      }
      throw error;
    }
    if (!isOwn(offer, prefix)) throw new Error("Odmowa sprzątnięcia oferty spoza prefiksu tego przebiegu");
    const status = publicationStatus(offer);
    if (status === "INACTIVE") await deleteInactiveOwnOffer(client, own.id, prefix);
    else if (status !== "ENDED") await endActiveOffer(client, own.id);
    ended.push(own.id);
  }
  return ended;
}

export async function allegroOfferPublicationStatus(id: string): Promise<string> {
  const client = await allegroClient();
  try {
    return publicationStatus(await readOffer(client, id));
  } catch (error) {
    if (error instanceof Error && error.message.includes("HTTP 404")) return "GONE";
    throw error;
  }
}
