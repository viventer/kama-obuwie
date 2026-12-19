/**
 * The refunds of the P24 stand-in (F8): POST /transaction/refund and GET /refund/by/orderId/{orderId}, after the
 * documentation of P24 read on 2026-12-19. Not compared with the sandbox yet. A payment is a session of `fake.sessions`
 * with status 2; the payment lookup reads the same sessions.
 */
type Reply = { status: number; body: object } | "lost";

export type FakeRefund = {
  requestId: string;
  refundsUuid: string;
  orderId: number;
  sessionId: string;
  amount: number;
  description?: string;
  /** 1 done, 2 and 3 waiting, 4 rejected. P24 starts with 3; a test changes it. */
  status: 1 | 2 | 3 | 4;
};

type Session = { status: 0 | 1 | 2; amount: number; orderId: number };

export const initialP24Refunds = () => ({
  mode: {
    /** lost takes the refund and drops the response; reject refuses with 409; down answers 500 and takes nothing. */
    create: "ok" as "ok" | "lost" | "reject" | "down",
    /** late does not show the refunds it took yet; down answers 500. */
    list: "ok" as "ok" | "late" | "down",
  },
  /** Every refund P24 took, by `requestId`: what costs money. */
  taken: new Map<string, FakeRefund>(),
  /** `urlStatus` of the last request. */
  urlStatus: null as string | null,
});

/** Null: the request is not about a refund. */
export function answerP24Refund(
  state: ReturnType<typeof initialP24Refunds>,
  sessions: Map<string, Session>,
  request: { method: string; url: string; body: Record<string, unknown> },
): Reply | null {
  const { method, url, body } = request;
  if (method === "POST" && url === "/transaction/refund")
    return createRefund(state, sessions, body);

  const listed = /^\/refund\/by\/orderId\/(\d+)$/.exec(url);
  if (method !== "GET" || !listed) return null;
  if (state.mode.list === "down")
    return { status: 500, body: { error: "Unknown error", code: 500 } };
  const orderId = Number(listed[1]);
  const refunds = [...state.taken.values()].filter(
    (refund) => refund.orderId === orderId,
  );
  if (refunds.length === 0 || state.mode.list === "late")
    return { status: 404, body: { error: "Refund not found", code: 404 } };
  const { sessionId } = refunds[0];
  return {
    status: 200,
    body: {
      data: {
        orderId,
        sessionId,
        amount: sessions.get(sessionId)?.amount,
        currency: "PLN",
        refunds: refunds.map(({ requestId, amount, description, status }) => ({
          batchId: 0,
          requestId,
          date: "2026-01-01 12:00:00",
          login: "api",
          description,
          status,
          amount,
        })),
      },
      responseCode: 0,
    },
  };
}

function createRefund(
  state: ReturnType<typeof initialP24Refunds>,
  sessions: Map<string, Session>,
  body: Record<string, unknown>,
): Reply {
  const { requestId, refundsUuid, urlStatus, refunds } = body as {
    requestId?: string;
    refundsUuid?: string;
    urlStatus?: string;
    refunds?: Omit<FakeRefund, "requestId" | "refundsUuid" | "status">[];
  };
  if (state.mode.create === "down")
    return { status: 500, body: { error: "Unknown error", code: 500 } };
  const invalid = (error: string): Reply => ({
    status: 400,
    body: { error, code: 400 },
  });
  const refund = refunds?.[0];
  if (
    !requestId ||
    requestId.length > 45 ||
    !refundsUuid ||
    refundsUuid.length > 35 ||
    refunds?.length !== 1 ||
    !refund ||
    !Number.isInteger(refund.amount) ||
    refund.amount <= 0 ||
    (refund.description?.length ?? 0) > 35
  )
    return invalid("Invalid input parameters");
  // One `requestId` pays once.
  if (state.taken.has(requestId)) return invalid("Request already exists");

  const refuse = (message: string): Reply => ({
    status: 409,
    body: { error: [{ ...refund, status: false, message }], code: 409 },
  });
  const session = sessions.get(refund.sessionId);
  if (!session || session.orderId !== refund.orderId)
    return refuse("Transaction not found");
  if (session.status !== 2)
    return refuse("Transaction in wrong status - cannot refund");
  if (state.mode.create === "reject")
    return refuse("Insufficient funds available");
  const refunded = [...state.taken.values()]
    .filter(
      ({ sessionId, status }) => sessionId === refund.sessionId && status !== 4,
    )
    .reduce((sum, { amount }) => sum + amount, 0);
  if (refunded + refund.amount > session.amount)
    return refuse(
      "The amount of refund exceeds available amount for the transaction",
    );

  state.urlStatus = urlStatus ?? null;
  state.taken.set(requestId, { ...refund, requestId, refundsUuid, status: 3 });
  if (state.mode.create === "lost") return "lost";
  return {
    status: 201,
    body: {
      data: [{ ...refund, status: true, message: "success" }],
      responseCode: 0,
    },
  };
}
