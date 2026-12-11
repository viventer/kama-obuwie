import type { PlacedOrder, PlaceOrder } from "./schemas";

/** A refused or failed request. The message is for the customer; it is empty when the server gave none. */
export class RequestError extends Error {
  /** 0 when there was no answer. */
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "RequestError";
    this.status = status;
  }
}

/** What to show the customer after a failed request. */
export const getFailureMessage = (error: unknown, fallback: string): string =>
  (error instanceof RequestError && error.message) || fallback;

export function sendOrder(order: PlaceOrder): Promise<PlacedOrder> {
  return post("/api/orders", order);
}

/** Opens a payment. `url` is the P24 page. */
export function startPayment(orderId: string): Promise<{ url: string }> {
  return post("/api/p24/register", { orderId });
}

async function post<T>(url: string, body: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RequestError(0, "");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const message =
      data && typeof data === "object" && "message" in data
        ? String(data.message)
        : "";
    throw new RequestError(response.status, message);
  }
  return data as T;
}
