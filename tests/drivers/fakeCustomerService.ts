/**
 * The message center, the issues, the parcels and the refunds list of Allegro, as described in F10 tech-notes.md §3.
 * `fakeServices.ts` passes it every request to these paths. Messages are kept oldest first and answered newest first.
 */
type Json = Record<string, unknown>;

export type FakeMessage = {
  id: string;
  createdAt: string;
  text: string;
  author: { role: string; login?: string };
  attachments?: Json[];
} & Json;

export type CustomerServiceRequest = {
  method: string;
  /** Without the query. */
  path: string;
};
/** What happens to one request. Without it Allegro carries it out and answers. */
export type CustomerServiceFault = {
  carriedOut: boolean;
  /** "lost" drops the connection, a number refuses. */
  reply: "lost" | number;
};

export function initialCustomerService() {
  return {
    /** Message center threads by id. `fields` replace what the fake says about the thread. */
    threads: new Map<
      string,
      { type: string; fields: Json; messages: FakeMessage[] }
    >(),
    /** Discussions and claims by id. */
    issues: new Map<string, { fields: Json; chat: FakeMessage[] }>(),
    /** What we sent, in order: only what Allegro carried out. */
    sent: [] as { path: string; body: Json }[],
    /** `GET /payments/refunds`, for every payment. */
    refunds: [] as Json[],
    /** Waybill → statuses. */
    parcels: new Map<string, Json[]>(),
    files: 0,
    messages: 0,
    /** Runs when a request arrives, before Allegro does anything. */
    before: null as
      | ((request: CustomerServiceRequest) => Promise<void> | void)
      | null,
    fault: (
      _request: CustomerServiceRequest,
    ): CustomerServiceFault | undefined => undefined,
  };
}
type State = ReturnType<typeof initialCustomerService>;

const PATHS =
  /^\/(messaging|sale\/issues|payments\/refunds$|order\/carriers\/[^/]+\/tracking$)/;
const PAGE = 20;

type Reply = { status: number; body: object };
const ok = (body: object = {}): Reply => ({ status: 200, body });
const refuse = (status: number): Reply => ({
  status,
  body: { errors: [{ code: "E", message: "e", userMessage: "Odmowa" }] },
});

/** Undefined: not a request of customer service. */
export async function answerCustomerService(
  state: State,
  { method, url, body }: { method: string; url: URL; body: Json },
): Promise<Reply | "lost" | undefined> {
  const path = url.pathname;
  if (!PATHS.test(path) || (path === "/payments/refunds" && method !== "GET"))
    return undefined;
  await state.before?.({ method, path });
  const fault = state.fault({ method, path });
  const reply =
    fault?.carriedOut === false
      ? ok()
      : carryOut(state, { method, path, url, body });
  if (fault?.reply === "lost") return "lost";
  return fault ? refuse(fault.reply) : reply;
}

function carryOut(
  state: State,
  request: { method: string; path: string; url: URL; body: Json },
): Reply {
  const { method, path, url, body } = request;
  const query = url.searchParams;
  if (path === "/payments/refunds") return ok({ refunds: state.refunds });
  if (path.endsWith("/tracking"))
    return ok({
      waybills: query.getAll("waybill").map((waybill) => ({
        waybill,
        trackingDetails: state.parcels.has(waybill)
          ? { statuses: state.parcels.get(waybill) }
          : null,
      })),
    });
  if (/\/(message-)?attachments$/.test(path)) {
    state.files += 1;
    return { status: 201, body: { id: `file-${state.files}` } };
  }
  if (/\/(message-)?attachments\//.test(path)) return ok();

  const [, id, action] =
    /^\/(?:messaging\/threads|sale\/issues)(?:\/([^/]+))?(?:\/([a-z]+))?$/.exec(
      path,
    ) ?? [];
  if (path.startsWith("/messaging")) {
    if (!id) return ok(threadsPage(state, query));
    const thread = state.threads.get(id);
    if (!thread) return refuse(404);
    if (!action) return ok(toThread(id, thread));
    if (action === "read") return ok();
    if (method === "GET")
      return ok(page("messages", [...thread.messages].reverse(), query));
    const message = send(state, path, body);
    thread.messages.push(message);
    return { status: 201, body: message };
  }

  if (!id) return ok({ issues: issuesPage(state, query) });
  const issue = state.issues.get(id);
  if (!issue) return refuse(404);
  if (!action) return ok(toIssue(id, issue));
  if (action === "chat")
    return ok({ chat: slice([...issue.chat].reverse(), query) });
  if (action === "message") {
    const message = send(state, path, body);
    issue.chat.push(message);
    // [docs] A message of a return type says whether the shoes go back. Not tried on the sandbox (tech-notes.md §7).
    if (String(body.type).startsWith("RETURN_"))
      (issue.fields.currentState as Json).returnRequired =
        body.type !== "RETURN_NOT_REQUIRED";
    return { status: 201, body: { id: message.id } };
  }
  const currentState = issue.fields.currentState as Json;
  if (currentState.status !== "CLAIM_SUBMITTED") return refuse(409);
  state.sent.push({ path, body });
  currentState.status = "CLAIM_ACCEPTED";
  return ok();
}

function send(state: State, path: string, body: Json): FakeMessage {
  state.sent.push({ path, body });
  state.messages += 1;
  return {
    id: `ours-${state.messages}`,
    createdAt: new Date().toISOString(),
    text: String(body.text),
    author: { role: "SELLER", login: "fixture" },
  };
}

const toThread = (
  id: string,
  {
    type,
    fields,
    messages,
  }: { type: string; fields: Json } & {
    messages: FakeMessage[];
  },
) => ({
  id,
  type,
  status: "OPEN",
  lastMessageDateTime: messages.at(-1)?.createdAt,
  participants: [
    { role: "USER", login: "fixture" },
    { role: "USER", login: "kupujacy_1" },
  ],
  ...fields,
});

const threadsPage = (state: State, query: URLSearchParams) =>
  page(
    "threads",
    [...state.threads]
      .map(([id, thread]) => toThread(id, thread))
      .sort((a, b) =>
        String(b.lastMessageDateTime).localeCompare(
          String(a.lastMessageDateTime),
        ),
      ),
    query,
  );

function page(name: string, items: object[], query: URLSearchParams) {
  const start = Number(query.get("page.id") ?? 0);
  const end = start + PAGE;
  return {
    [name]: items.slice(start, end),
    nextPage: end < items.length ? { id: String(end) } : null,
  };
}

const slice = <T>(items: T[], query: URLSearchParams): T[] => {
  const offset = Number(query.get("offset") ?? 0);
  return items.slice(offset, offset + Number(query.get("limit") ?? 10));
};

const toIssue = (
  id: string,
  { fields, chat }: { fields: Json; chat: FakeMessage[] },
) => {
  const isAnswered = chat.some(({ author }) => author.role === "SELLER");
  return {
    id,
    buyer: { login: "kupujacy_1" },
    chat: {
      lastMessage: {
        status: isAnswered
          ? chat.at(-1)?.author.role === "SELLER"
            ? "SELLER_REPLIED"
            : "BUYER_REPLIED"
          : "NEW",
        createdAt: chat.at(-1)?.createdAt,
      },
    },
    ...fields,
  };
};

function issuesPage(state: State, query: URLSearchParams) {
  const statuses = query.getAll("status");
  const issues = [...state.issues]
    .map(([id, issue]) => toIssue(id, issue) as Json)
    .filter(
      ({ currentState }) =>
        statuses.length === 0 ||
        statuses.includes(String((currentState as Json).status)),
    )
    .sort((a, b) => String(b.openedDate).localeCompare(String(a.openedDate)));
  return slice(issues, query);
}
