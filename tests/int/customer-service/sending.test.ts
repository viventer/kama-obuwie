import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CustomerThread,
  SendMessage,
} from "@/modules/customer-service/schemas";
import {
  markNoReplyNeeded,
  resolveThread,
  sendMessage,
  setReminder,
  undoNoReplyNeeded,
} from "@/modules/customer-service/server/service";
import { readSummary } from "@/modules/customer-service/server/summary";
import type { AiProposal } from "@/server/ai/schemas";
import { adminDB } from "@/server/firebase";
import {
  ANNA,
  addIssue,
  addThread,
  message,
  SYSTEM,
  savedThread,
  seedThread,
} from "../../drivers/customerService";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import { buildThread } from "../../fixtures/customer-thread";
import { isolateTests } from "../../support/intTests";

isolateTests();

let logs: string[];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T09:21:00Z"));
  await connectFakeAllegro();
  logs = [];
  vi.spyOn(console, "error").mockImplementation((...args) => {
    logs.push(args.join(" "));
  });
  addThread("t1", [message("buyer", "m1", "2026-12-14T07:00:00Z")]);
  await seedThread("msg_t1", buildThread());
});

const TEXT = "Dzień dobry, rozmiar 38 jest dostępny.";
const input = (fields: Partial<SendMessage> = {}): SendMessage => ({
  threadId: "msg_t1",
  kind: "REPLY",
  text: TEXT,
  attachments: [],
  proposal: null,
  lastSeenMessageId: "m1",
  ...fields,
});
const send = (fields?: Partial<SendMessage>) =>
  sendMessage(ANNA, input(fields));
const sentTexts = () =>
  fake.customerService.sent.map(({ body }) => String(body.text));
const replyLog = async () =>
  (await adminDB.collection("replyLog").get()).docs.map((doc) => doc.data());

const isSending = ({ method, path }: { method: string; path: string }) =>
  method === "POST" && /\/messages?$/.test(path);

describe("sending a message", () => {
  // K2, K14, K18, K3
  it("sends once, marks the message as resolved and writes no text or login down", async () => {
    const file = new File(["%PDF-1.4"], "karta.pdf", {
      type: "application/pdf",
    });
    expect(await send({ attachments: [file] })).toMatchObject({
      status: "SENT",
      warnings: [],
    });
    expect(fake.customerService.sent).toEqual([
      {
        path: "/messaging/threads/t1/messages",
        body: { text: TEXT, attachments: [{ id: "file-1" }] },
      },
    ]);
    expect(await savedThread("msg_t1")).toMatchObject({
      state: "RESOLVED",
      lastMessageId: "ours-1",
      lastMessageFrom: "SELLER",
      hasOurReply: true,
    });
    expect(await replyLog()).toEqual([
      {
        at: "2026-12-14T09:21:00.000Z",
        templateId: null,
        variantId: null,
        result: "MANUAL",
        tab: "MESSAGES",
        by: "anna",
      },
    ]);
    expect((await readSummary())?.total).toBe(0);
    expect(fake.requests.map(({ url }) => url)).toContain(
      "/messaging/threads/t1/read",
    );
  });

  it("refuses the system, an unfilled field and a proposal of another thread", async () => {
    await expect(sendMessage(SYSTEM, input())).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      send({ text: "Zwrot {kwota_zwrotu} wysłany." }),
    ).rejects.toMatchObject({ code: "INVALID" });
    await expect(
      send({
        proposal: {
          subjectKey: "thread_msg_t10_m_m1_reply",
          n: 1,
          edited: false,
        },
      }),
    ).rejects.toMatchObject({ code: "INVALID" });
    expect(sentTexts()).toEqual([]);
  });

  it("stops when somebody has written since, also another person of ours, and sends after a look at it", async () => {
    const thread = fake.customerService.threads.get("t1");
    thread?.messages.push(message("buyer", "m2", "2026-12-14T09:20:00Z"));
    expect(await send()).toMatchObject({
      status: "NEW_MESSAGE",
      messages: [{ id: "m2", from: "BUYER" }],
    });
    thread?.messages.push(message("ours", "m3", "2026-12-14T09:20:30Z"));
    expect(await send({ lastSeenMessageId: "m2" })).toMatchObject({
      status: "NEW_MESSAGE",
      messages: [{ id: "m3", from: "US" }],
    });
    expect(sentTexts()).toEqual([]);
    expect((await send({ lastSeenMessageId: "m3" })).status).toBe("SENT");
  });

  // K9
  it("a lost answer of a message that arrived counts as sent", async () => {
    fake.customerService.fault = (request) =>
      isSending(request) ? { carriedOut: true, reply: "lost" } : undefined;
    expect((await send()).status).toBe("SENT");
    expect((await savedThread("msg_t1")).state).toBe("RESOLVED");
    expect(sentTexts()).toEqual([TEXT]);
  });

  // K9
  it("when nobody can check a lost answer it says so, and the next click does not send again", async () => {
    let hasSent = false;
    fake.customerService.fault = (request) => {
      if (isSending(request)) {
        hasSent = true;
        return { carriedOut: true, reply: 502 };
      }
      return hasSent ? { carriedOut: false, reply: 500 } : undefined;
    };
    expect(await send()).toEqual({
      status: "UNKNOWN_OUTCOME",
      checkHref: expect.stringMatching(/^https:\/\/salescenter\.allegro\.com/),
    });
    expect((await savedThread("msg_t1")).state).toBe("TO_REPLY");

    // Allegro still does not show the conversation: nothing may leave.
    await expect(send()).rejects.toMatchObject({ code: "EXTERNAL" });
    fake.customerService.fault = () => undefined;
    expect((await send()).status).toBe("SENT");
    expect(sentTexts()).toEqual([TEXT]);
    expect(await replyLog()).toHaveLength(1);
  });

  // K9, K14, K24
  it("a try that finds its message already saved by the sync counts it once, also after the buyer wrote again", async () => {
    const subjectKey = "thread_msg_t1_m_m1_reply";
    await seedProposal(subjectKey);
    const proposal = { subjectKey, n: 1, edited: false };
    fake.customerService.fault = (request) =>
      isSending(request) ? { carriedOut: true, reply: 502 } : undefined;
    // The answer is lost and the conversation does not show the message yet.
    const messages = fake.customerService.threads.get("t1")?.messages ?? [];
    fake.customerService.before = ({ method }) => {
      if (method === "GET" && messages.length > 1)
        fake.customerService.fault = () => ({ carriedOut: false, reply: 500 });
    };
    expect((await send({ proposal })).status).toBe("UNKNOWN_OUTCOME");
    expect(await replyLog()).toEqual([]);

    fake.customerService.before = null;
    fake.customerService.fault = () => undefined;
    // The sync came first.
    await adminDB.doc("customerThreads/msg_t1").update({
      lastMessageId: "ours-1",
      lastMessageAt: messages[1].createdAt,
      lastMessageFrom: "SELLER",
      state: "RESOLVED",
    });
    expect((await send({ proposal })).status).toBe("SENT");
    expect(await replyLog()).toEqual([
      expect.objectContaining({ result: "UNCHANGED", templateId: "E" }),
    ]);
    expect(
      (await adminDB.doc(`aiProposals/${subjectKey}`).get()).get("accepted"),
    ).toMatchObject({ n: 1, by: "anna" });

    messages.push(message("buyer", "m3", "2026-12-14T09:30:00Z"));
    vi.setSystemTime(new Date("2026-12-14T09:31:00Z"));
    await adminDB.doc("customerThreads/msg_t1").update({
      lastMessageId: "m3",
      lastMessageAt: "2026-12-14T09:30:00.000Z",
      lastMessageFrom: "BUYER",
      state: "TO_REPLY",
    });
    expect((await send({ proposal })).status).toBe("SENT");
    expect(await replyLog()).toHaveLength(1);
    expect(sentTexts()).toEqual([TEXT]);
    expect((await savedThread("msg_t1")).state).toBe("TO_REPLY");
  });

  it("a refusal of Allegro leaves the thread as it was", async () => {
    fake.customerService.fault = (request) =>
      isSending(request) ? { carriedOut: false, reply: 409 } : undefined;
    await expect(send()).rejects.toMatchObject({ code: "EXTERNAL" });
    expect((await savedThread("msg_t1")).state).toBe("TO_REPLY");
    expect(await replyLog()).toEqual([]);
  });

  // K9
  it("two clicks at the same moment send one message", async () => {
    const results = await Promise.allSettled([
      send(),
      sendMessage({ ...ANNA, userId: "ewa" }, input()),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled").length).toBe(
      1,
    );
    expect(sentTexts()).toEqual([TEXT]);
    // And one after the other.
    expect((await send()).status).toBe("SENT");
    expect(sentTexts()).toEqual([TEXT]);
    expect(await replyLog()).toHaveLength(1);
  });

  // K14, K24
  it("notes the template and accepts the proposal, and a failure of the acceptance is only logged", async () => {
    const subjectKey = "thread_msg_t1_m_m1_reply";
    const proposal = { subjectKey, n: 1, edited: true };
    expect(await send({ proposal })).toMatchObject({
      status: "SENT",
      warnings: [],
    });
    expect(logs.join("\n")).toContain("customerService.markProposalAccepted");
    expect(logs.join("\n")).not.toMatch(/kupujacy_1|rozmiar 38/);

    addThread("t1", [message("buyer", "m1", "2026-12-14T07:00:00Z")]);
    await seedProposal(subjectKey);
    expect((await send({ proposal })).status).toBe("SENT");
    const accepted = await adminDB.doc(`aiProposals/${subjectKey}`).get();
    expect(accepted.get("accepted")).toMatchObject({
      n: 1,
      by: "anna",
      edited: true,
    });
    expect(await replyLog()).toContainEqual(
      expect.objectContaining({
        templateId: "E",
        variantId: "E1",
        result: "EDITED",
      }),
    );
  });
});

describe("states of a thread", () => {
  // K8
  it("a discussion waits after our answer until somebody marks it, and the reminder comes back at 7:00", async () => {
    addIssue("d1", [message("buyer", "m1", "2026-12-14T07:00:00Z")], {
      type: "DISPUTE",
      currentState: { status: "DISPUTE_ONGOING" },
    });
    await seedThread(
      "issue_d1",
      buildThread({
        source: "ISSUES",
        allegroId: "d1",
        tab: "DISPUTES",
        allegroStatus: "DISPUTE_ONGOING",
      }),
    );
    await send({ threadId: "issue_d1", kind: "END_REQUEST" });
    expect(fake.customerService.sent[0].body.type).toBe("END_REQUEST");
    expect(await savedThread("issue_d1")).toMatchObject({
      state: "TO_REPLY",
      hasOurReply: true,
    });
    expect((await readSummary())?.tabs.DISPUTES.count).toBe(1);

    const remind = (day: string) =>
      setReminder(ANNA, { threadId: "issue_d1", day, note: null });
    await expect(remind("2026-12-14")).rejects.toMatchObject({
      code: "INVALID",
    });
    await remind("2026-12-20");
    expect(await savedThread("issue_d1")).toMatchObject({
      state: "REMINDER",
      reminderAt: "2026-12-20T06:00:00.000Z",
    });
    expect((await readSummary())?.tabs.DISPUTES.count).toBe(0);
    await resolveThread(ANNA, { threadId: "issue_d1", note: "Załatwione" });
    expect(await savedThread("issue_d1")).toMatchObject({
      state: "RESOLVED",
      reminderAt: null,
      note: { text: "Załatwione", by: "anna" },
    });
    await expect(markNoReplyNeeded(ANNA, "issue_d1")).rejects.toMatchObject({
      code: "INVALID",
    });
  });

  // K8, K19
  it("„Nie wymaga odpowiedzi” can be undone, and a claim without a decision cannot be resolved", async () => {
    const stateOf = async () => (await savedThread("msg_t1")).state;
    await markNoReplyNeeded(ANNA, "msg_t1");
    expect(await stateOf()).toBe("NO_REPLY_NEEDED");
    await undoNoReplyNeeded(ANNA, "msg_t1");
    expect(await stateOf()).toBe("TO_REPLY");
    await resolveThread(ANNA, { threadId: "msg_t1" });
    await undoNoReplyNeeded(ANNA, "msg_t1");
    expect(await stateOf()).toBe("RESOLVED");

    const claim = (allegroStatus: string): CustomerThread =>
      buildThread({ tab: "CLAIMS", source: "ISSUES", allegroStatus });
    await seedThread("issue_c1", claim("CLAIM_SUBMITTED"));
    await expect(
      resolveThread(ANNA, { threadId: "issue_c1" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await seedThread("issue_c1", claim("CLAIM_REJECTED"));
    await resolveThread(ANNA, { threadId: "issue_c1" });
    expect((await savedThread("issue_c1")).state).toBe("RESOLVED");
  });
});

async function seedProposal(subjectKey: string): Promise<void> {
  const at = "2026-12-14T07:10:00.000Z";
  const proposal: AiProposal = {
    subjectKey,
    feature: "F10",
    versions: [
      {
        n: 1,
        output: {
          answer: {
            kind: "REPLY",
            templateId: "E",
            variantId: "E1",
            size: "38",
            text: TEXT,
            note: "z danych",
          },
        },
        imagePath: null,
        instruction: null,
        basedOn: null,
        taskId: "F10.reply",
        promptVersion: 1,
        rulesVersion: null,
        model: "model-1",
        costUsd: 0,
        createdBy: "system",
        createdAt: at,
      },
    ],
    generating: null,
    error: null,
    accepted: null,
    updatedAt: at,
    expireAt: new Date("2027-01-14T07:10:00.000Z"),
  };
  await adminDB.doc(`aiProposals/${subjectKey}`).set(proposal);
}
