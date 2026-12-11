import { crc32, deflateSync } from "node:zlib";
import { getAllegroUserAccessToken } from "@/integrations/allegro/auth";
import { allegroRequest } from "@/integrations/allegro/client";
import type { ProductParameters } from "@/modules/catalog/schemas";
import { getAllegroCategories } from "@/modules/catalog/server/allegroCategories";
import { getProductParameters } from "@/modules/catalog/server/allegroProducts";
import { getOfferOptions } from "@/modules/offers/server/allegro/offerOptions";
import { getResponsibleProducers } from "@/modules/offers/server/allegro/responsibleProducers";

const IMAGE_SIZE = 600;

export type SandboxOffer = {
  id: string;
  name: string;
  external?: { id: string };
  publication: { status: string };
  stock: { available: number };
  sellingMode: { price: { amount: string } };
};

/** The app fills these from the size, the color variant and the manufacturer code. */
const FILLED_BY_APP = [
  "rozmiar",
  "długość wkładki",
  "kolor",
  "kolor dodatkowy",
  "odcień",
  "kod producenta",
  "ean (gtin)",
];

/** A men's shoe category with a value for every required parameter that the panel user has to choose. */
export async function sandboxShoeCategory(): Promise<{
  allegroCategoryId: string;
  parameters: ProductParameters;
}> {
  const [category] = await getAllegroCategories("obuwie męskie");
  if (!category) throw new Error("The sandbox has no men's shoe category");
  const parameters = Object.values(await getProductParameters(category.id));
  const required = parameters.filter(
    ({ name, required }) =>
      required && !FILLED_BY_APP.includes(name.toLowerCase()),
  );
  return {
    allegroCategoryId: category.id,
    parameters: {
      required: Object.fromEntries(
        required.map(({ name, type, dictionary }) => [
          name,
          dictionary?.[0]?.value ?? (type === "string" ? "test" : 1),
        ]),
      ),
      optional: {},
    },
  };
}

/** Terms and the producer of the test account, the first of each. */
export async function sandboxSaleTerms() {
  const [options, producers] = await Promise.all([
    getOfferOptions(),
    getResponsibleProducers(),
  ]);
  const first = (name: string, list: { id: string; name: string }[]) => {
    if (!list[0]) throw new Error(`The sandbox account has no ${name}`);
    return list[0];
  };
  return {
    producer: first("responsible producer", producers).name,
    shippingRates: {
      AL1: { allegroId: first("shipping rates", options.shippingRates).id },
    },
    returnPolicy: { AL1: first("return policy", options.returnPolicies).id },
    impliedWarranty: {
      AL1: first("implied warranty", options.impliedWarranties).id,
    },
  };
}

/** Uploads a plain picture and returns its Allegro address. */
export async function uploadSandboxImage(): Promise<string> {
  const api = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL ?? "";
  const response = await fetch(
    `${api.replace("://api.", "://upload.")}/sale/images`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await getAllegroUserAccessToken()}`,
        Accept: "application/vnd.allegro.public.v1+json",
        "Content-Type": "image/png",
      },
      body: new Uint8Array(plainPng()),
    },
  );
  if (!response.ok) throw new Error(`Image upload: HTTP ${response.status}`);
  return ((await response.json()) as { location: string }).location;
}

export const readSandboxOffer = (id: string): Promise<SandboxOffer> =>
  allegroRequest({
    path: `/sale/product-offers/${id}`,
    errorMessage: "Sandbox offer",
  });

/** Deletes the offers. Allegro deletes only unpublished ones, so a published offer is ended. */
export async function removeSandboxOffers(ids: string[]): Promise<void> {
  for (const id of ids) {
    const errorMessage = `Removing the sandbox offer ${id}`;
    await allegroRequest({
      method: "DELETE",
      path: `/sale/offers/${id}`,
      errorMessage,
    }).catch(() =>
      allegroRequest({
        method: "PATCH",
        path: `/sale/product-offers/${id}`,
        body: { publication: { status: "ENDED" } },
        errorMessage,
      }),
    );
  }
}

function plainPng(): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(IMAGE_SIZE, 0);
  header.writeUInt32BE(IMAGE_SIZE, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const row = Buffer.alloc(1 + IMAGE_SIZE * 3, 200);
  row[0] = 0; // no filter
  const pixels = deflateSync(Buffer.concat(Array(IMAGE_SIZE).fill(row)));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", pixels),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

/** Throws until the offer list, which the sync reads, has the offers with this price. It follows them with a delay. */
export async function expectListed(
  ids: string[],
  price: string,
): Promise<void> {
  const { offers } = await allegroRequest<{ offers: SandboxOffer[] }>({
    path: "/sale/offers",
    query: { limit: 100 },
    errorMessage: "Sandbox offer list",
  });
  for (const id of ids) {
    const amount = offers.find((offer) => offer.id === id)?.sellingMode.price
      .amount;
    if (Number(amount) !== Number(price))
      throw new Error(`Offer ${id} is listed with the price ${amount}`);
  }
}
