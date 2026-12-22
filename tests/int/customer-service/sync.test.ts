import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as syncRoute } from "@/app/api/jobs/customer-service-sync/route";
import type { CustomerThread } from "@/modules/customer-service/schemas";
import { getThreadList } from "@/modules/customer-service/server/queries";
import { seedReplyTemplates } from "@/modules/customer-service/server/seed-templates";
import {
  acceptClaim,
  setReminder,
  syncCustomerService,
} from "@/modules/customer-service/server/service";
import {
  readLastSync,
  readSummary,
} from "@/modules/customer-service/server/summary";
import { AI_LIMITS } from "@/server/ai/limits";
import { runAsSystem } from "@/server/auth/actor";
import { readSummaries } from "@/server/background-actions/store";
import { adminDB } from "@/server/firebase";
import {
  deliver,
  loseCounters,
  pastUsage,
  startQstash,
} from "../../drivers/ai";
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
import { signedQstashRequest } from "../../support/qstash";
import { testRedis } from "../../support/redis";
import { callRouteWithRequest, type RouteHandler } from "../../support/route";

isolateTests();

let logs: string[];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setTime("2026-12-14T09:21:00Z");
  await connectFakeAllegro();
  logs = [];
  vi.spyOn(console, "error").mockImplementation((...args) => {
    logs.push(args.join(" "));
  });
  vi.spyOn(console, "log").mockImplementation(() => {});
  // The model of the fake gateway answers every question with a reply without a template.
  startQstash();
  fake.aiOutput = { answer: REPLY };
  await seedReplyTemplates();
});

const REPLY = {
  kind: "REPLY",
  templateId: null,
  variantId: null,
  size: null,
  text: "Dzień dobry,\n\nsprawdzimy to i odpiszemy jeszcze dziś.\n\nPozdrawiamy\nKama Obuwie",
  note: "Bez szablonu",
};

const setTime = (time: string) => vi.setSystemTime(new Date(time));
/** The Allegro token of the test would be expired by then. */
const hoursLater = async (time: string) => {
  setTime(time);
  await connectFakeAllegro();
};
// As the route of QStash runs it.
const sync = () => runAsSystem("qstash", () => syncCustomerService(SYSTEM));
/** The threads asked for a proposal in the run at this time. A lost generation ends as ERROR. */
const askedFor = async () =>
  (await adminDB.collection("customerThreads").get()).docs
    .filter(
      (doc) =>
        doc.get("proposal.since") === new Date().toISOString() &&
        doc.get("proposal.status") !== "ERROR",
    )
    .map(({ id }) => id)
    .sort();
/** What QStash would bring to the worker of F0 after the run. */
const deliverAll = async () => {
  for (const { jobId } of fake.qstashMessages.splice(0))
    expect(await deliver(String(jobId))).toBe(200);
};
const allegroRequests = () =>
  fake.requests.filter(({ url }) => /^\/(messaging|sale\/issues)/.test(url));
const savedIds = async () =>
  (await adminDB.collection("customerThreads").get()).docs.map(({ id }) => id);

describe("sync of customer service", () => {
  // K1, K2, K3
  it("the first run takes the last 14 days and running claims of any age, and only reads", async () => {
    addThread("question", [
      message("buyer", "m1", "2026-12-13T19:00:00Z"),
      // Neither hides the question nor counts as our answer.
      message("bot", "m2", "2026-12-13T19:00:05Z"),
    ]);
    addThread("answered", [
      message("buyer", "m1", "2026-12-12T08:00:00Z"),
      message("ours", "m2", "2026-12-12T09:00:00Z"),
    ]);
    addThread("old", [message("buyer", "m1", "2026-11-20T08:00:00Z")]);
    addThread("problem", [message("buyer", "m1", "2026-12-14T08:00:00Z")], {
      type: "POST_PURCHASE_ISSUE",
      fields: { subType: "NO_REFUND" },
    });
    addIssue("claim", [
      { ...message("buyer", "m1", "2026-08-01T08:00:00Z") },
      { ...message("ours", "m2", "2026-08-02T08:00:00Z") },
    ]);
    addIssue(
      "decided",
      [message("buyer", "m1", "2026-10-20T08:00:00Z")],
      {},
      { status: "CLAIM_ACCEPTED" },
    );

    expect(await sync()).toEqual({ skipped: false, threads: 4 });
    expect((await savedIds()).sort()).toEqual([
      "issue_claim",
      "msg_answered",
      "msg_problem",
      "msg_question",
    ]);
    expect(await savedThread("msg_question")).toMatchObject({
      state: "TO_REPLY",
      buyerLogin: "kupujacy_1",
      lastMessageId: "m1",
      lastMessageFrom: "BUYER",
      hasOurReply: false,
    });
    expect((await savedThread("msg_answered")).state).toBe("RESOLVED");
    expect(await savedThread("msg_problem")).toMatchObject({
      tab: "DISPUTES",
      reason: "NO_REFUND",
    });
    expect(await savedThread("issue_claim")).toMatchObject({
      tab: "CLAIMS",
      state: "TO_REPLY",
      hasOurReply: true,
      decisionDueDate: "2026-12-28T22:59:00.000Z",
    });
    expect(await askedFor()).toEqual(["msg_problem", "msg_question"]);
    expect((await readSummary())?.total).toBe(3);
    expect(allegroRequests().filter(({ method }) => method !== "GET")).toEqual(
      [],
    );
    // K21: no text of a conversation in the database.
    const all = await adminDB.collection("customerThreads").get();
    expect(JSON.stringify(all.docs.map((doc) => doc.data()))).not.toContain(
      "Treść",
    );
  });

  // K1
  it("does nothing at night", async () => {
    addThread("question", [message("buyer", "m1", "2026-12-14T19:00:00Z")]);
    setTime("2026-12-14T20:16:00Z");
    expect(await sync()).toEqual({ skipped: true, threads: 0 });
    expect(allegroRequests()).toEqual([]);
  });

  // K2, K22
  it("later runs read only what changed, and a new message drops the old proposal", async () => {
    addThread("question", [message("buyer", "m1", "2026-12-14T08:00:00Z")]);
    addThread("quiet", [message("buyer", "m1", "2026-12-14T08:00:00Z")]);
    await sync();
    await adminDB.doc("customerThreads/msg_question").update({
      state: "NO_REPLY_NEEDED",
      proposal: proposalFor("m1", "READY"),
    });
    fake.requests.length = 0;

    setTime("2026-12-14T09:36:00Z");
    fake.customerService.threads
      .get("question")
      ?.messages.push(message("buyer", "m2", "2026-12-14T09:30:00Z"));
    expect(await sync()).toEqual({ skipped: false, threads: 1 });
    expect(await savedThread("msg_question")).toMatchObject({
      state: "TO_REPLY",
      lastMessageId: "m2",
      // The one of m1 is gone; the run asks for the new message at once.
      proposal: { forMessageId: "m2" },
    });
    expect(allegroRequests().some(({ url }) => url.includes("/quiet"))).toBe(
      false,
    );
  });

  // K2
  it("an end in Allegro without a message closes a discussion, and a decision there is seen", async () => {
    const at = "2026-12-14T08:00:00Z";
    addThread("problem", [message("buyer", "m1", at)], {
      type: "POST_PURCHASE_ISSUE",
    });
    addIssue("claim", [message("buyer", "m1", at)]);
    await sync();

    await hoursLater("2026-12-14T12:00:00Z");
    addThread("problem", [message("buyer", "m1", at)], {
      type: "POST_PURCHASE_ISSUE",
      fields: { status: "CLOSED" },
    });
    addIssue(
      "claim",
      [message("buyer", "m1", at)],
      {},
      { status: "CLAIM_REJECTED" },
    );
    await sync();
    expect((await savedThread("msg_problem")).state).toBe("CLOSED");
    expect(await savedThread("issue_claim")).toMatchObject({
      allegroStatus: "CLAIM_REJECTED",
      state: "TO_REPLY",
    });
  });

  it("one unreadable thread stops nobody, is logged without personal data and is read again", async () => {
    addThread("broken", [message("buyer", "m1", "2026-12-14T08:00:00Z")]);
    addThread("fine", [message("buyer", "m1", "2026-12-14T08:00:00Z")]);
    fake.customerService.fault = ({ path }) =>
      path === "/messaging/threads/broken/messages"
        ? { carriedOut: false, reply: 500 }
        : undefined;
    expect((await sync()).threads).toBe(1);
    expect(await savedIds()).toEqual(["msg_fine"]);
    expect(logs.join("\n")).toContain("msg_broken");
    expect(logs.join("\n")).not.toMatch(/kupujacy_1|Treść/);

    // Hours later nothing in it is new, so only the memory of the failure brings it back.
    fake.customerService.fault = () => undefined;
    await hoursLater("2026-12-14T15:00:00Z");
    await sync();
    expect((await savedIds()).sort()).toEqual(["msg_broken", "msg_fine"]);
  });

  it("a reminder set while the thread is being read stays", async () => {
    addThread("t1", [message("buyer", "m1", "2026-12-14T07:00:00Z")]);
    await seedThread("msg_t1", buildThread());
    let isSet = false;
    fake.customerService.before = async ({ path }) => {
      if (isSet || path !== "/messaging/threads/t1/messages") return;
      isSet = true;
      vi.setSystemTime(Date.now() + 1000);
      await setReminder(ANNA, {
        threadId: "msg_t1",
        day: "2026-12-16",
        note: "Zadzwonić",
      });
    };
    await sync();
    expect(isSet).toBe(true);
    expect(await savedThread("msg_t1")).toMatchObject({
      state: "REMINDER",
      reminderAt: "2026-12-16T06:00:00.000Z",
      note: { text: "Zadzwonić", by: "anna" },
    });
  });

  it("a claim accepted while it is being read does not wait for a decision again", async () => {
    addIssue("c1", [message("buyer", "m1", "2026-12-14T08:00:00Z")]);
    await sync();
    let isAccepted = false;
    fake.customerService.before = async ({ path }) => {
      // The status has been read by now.
      if (isAccepted || path !== "/sale/issues/c1/chat") return;
      isAccepted = true;
      vi.setSystemTime(Date.now() + 1000);
      await acceptClaim(ANNA, {
        threadId: "issue_c1",
        choices: {
          resolution: "REFUND",
          partialAmount: null,
          returnMethod: "RETURN_NOT_REQUIRED",
          template: "C",
        },
        text: "Uznajemy reklamację.",
        label: null,
        proposal: null,
        lastSeenMessageId: "m1",
      });
    };
    vi.setSystemTime(new Date("2026-12-14T09:36:00Z"));
    fake.customerService.issues
      .get("c1")
      ?.chat.push(message("bot", "m2", "2026-12-14T09:30:00Z"));
    await sync();
    expect(isAccepted).toBe(true);
    expect(await savedThread("issue_c1")).toMatchObject({
      allegroStatus: "CLAIM_ACCEPTED",
      lastMessageFrom: "SELLER",
      claimProgress: { resolution: "REFUND" },
    });
  });

  // K25
  it("asks again after a limit but not after an error, and ends a generation that nobody finishes", async () => {
    const seed = (id: string, proposal: CustomerThread["proposal"]) => {
      addThread(id, [message("buyer", "m1", "2026-12-14T07:00:00Z")]);
      return seedThread(
        `msg_${id}`,
        buildThread({ allegroId: id, lastMessageId: "m1", proposal }),
      );
    };
    await seed("limit", proposalFor("m1", "LIMIT"));
    await seed("error", proposalFor("m1", "ERROR"));
    await seed("ready", proposalFor("m1", "READY"));
    await seed("older", proposalFor("m0", "READY"));
    await seed("lost", {
      ...proposalFor("m1", "GENERATING"),
      since: "2026-12-14T09:17:00.000Z",
    });
    await seed("working", {
      ...proposalFor("m1", "GENERATING"),
      since: "2026-12-14T09:20:00.000Z",
    });
    await sync();
    expect(await askedFor()).toEqual(["msg_limit", "msg_older"]);
    await deliverAll();
    expect((await savedThread("msg_limit")).proposal?.status).toBe("READY");
    expect((await savedThread("msg_lost")).proposal?.status).toBe("ERROR");
    expect((await savedThread("msg_working")).proposal?.status).toBe(
      "GENERATING",
    );

    // A full limit is no failure, and the next threads would hear the same.
    await pastUsage(SYSTEM, AI_LIMITS.companyMonthUsd);
    // The counters are made again from the log.
    await loseCounters();
    await seed("first", proposalFor("m1", "LIMIT"));
    await seed("second", proposalFor("m1", "LIMIT"));
    await hoursLater("2026-12-14T09:36:00Z");
    const calls = fake.aiRequests.length;
    expect((await sync()).skipped).toBe(false);
    expect(await askedFor()).toHaveLength(1);
    expect(fake.aiRequests).toHaveLength(calls);
  });

  // K22
  it("a new message of the buyer ends with a ready proposal from the model", async () => {
    addThread("question", [message("buyer", "m1", "2026-12-14T09:00:00Z")]);
    await sync();
    await deliverAll();
    expect((await savedThread("msg_question")).proposal).toMatchObject({
      subjectKey: "thread_msg_question_m_m1_reply",
      forMessageId: "m1",
      status: "READY",
      templateId: null,
    });
    expect(fake.aiRequests).toHaveLength(1);
  });

  // K1
  it("a thread with an unreadable message keeps waiting and is read again", async () => {
    addThread("t1", [message("buyer", "m1", "2026-12-14T07:00:00Z")]);
    await sync();
    expect((await savedThread("msg_t1")).state).toBe("TO_REPLY");

    // Our answer from Sales Center can be read, the newer message of the buyer cannot.
    const unreadable = { ...message("buyer", "m3", ""), createdAt: undefined };
    fake.customerService.threads
      .get("t1")
      ?.messages.push(
        message("ours", "m2", "2026-12-14T09:25:00Z"),
        unreadable as unknown as ReturnType<typeof message>,
      );
    await hoursLater("2026-12-14T09:36:00Z");
    await sync();
    expect(await savedThread("msg_t1")).toMatchObject({
      state: "TO_REPLY",
      lastMessageId: "m2",
    });
    expect((await readLastSync()).retry).toEqual([
      { source: "MESSAGING", allegroId: "t1" },
    ]);

    // Readable now, though older than the last run: only the retry brings it.
    unreadable.createdAt = "2026-12-14T09:26:00Z" as never;
    await hoursLater("2026-12-14T15:00:00Z");
    await sync();
    expect(await savedThread("msg_t1")).toMatchObject({
      state: "TO_REPLY",
      lastMessageId: "m3",
      lastMessageFrom: "BUYER",
    });
  });

  it("a second run at the same time does nothing and leaves the last run as it was", async () => {
    addThread("t1", [message("buyer", "m1", "2026-12-14T07:00:00Z")]);
    await testRedis().set("customerService:syncLock", "other-run", { ex: 60 });
    expect(await sync()).toEqual({ skipped: true, threads: 0 });
    expect(await readLastSync()).toEqual(expect.objectContaining({ at: null }));
    expect(allegroRequests()).toEqual([]);
    await testRedis().del("customerService:syncLock");
    expect((await sync()).skipped).toBe(false);
  });

  it("the first run of a day removes finished threads after 90 days", async () => {
    const old = {
      lastMessageAt: "2026-09-10T08:00:00.000Z",
      updatedAt: "2026-09-10T08:00:00.000Z",
    };
    await seedThread("msg_gone", buildThread({ ...old, state: "RESOLVED" }));
    await seedThread("msg_waiting", buildThread(old));
    await seedThread(
      "msg_marked-late",
      buildThread({
        ...old,
        state: "RESOLVED",
        updatedAt: "2026-12-01T08:00:00.000Z",
      }),
    );
    await sync();
    expect((await savedIds()).sort()).toEqual([
      "msg_marked-late",
      "msg_waiting",
    ]);
  });

  it("threads gone from Allegro do not fail the run", async () => {
    for (const id of ["gone1", "gone2", "gone3"])
      addThread(id, [message("buyer", "m1", "2026-12-14T08:00:00Z")]);
    fake.customerService.fault = ({ path }) =>
      /^\/messaging\/threads\/gone\d\/messages/.test(path)
        ? { carriedOut: false, reply: 404 }
        : undefined;
    expect((await sync()).threads).toBe(0);
    const last = await readLastSync();
    expect(last.at).toBe(new Date().toISOString());
    expect(last.retry).toEqual([]);
    fake.customerService.fault = () => undefined;
  });

  it("a failed run is in the background actions, the next one takes what was missed", async () => {
    addThread("first", [message("buyer", "m1", "2026-12-14T08:00:00Z")]);
    expect(await callSync("run-1")).toBe(200);
    setTime("2026-12-14T09:36:00Z");
    fake.customerService.fault = () => ({ carriedOut: false, reply: 500 });
    expect(await callSync("run-2")).toBe(500);
    expect((await readSummaries()).map(({ id, state }) => [id, state])).toEqual(
      [["system:customer-service-sync", "failed"]],
    );

    addThread("missed", [message("buyer", "m1", "2026-12-14T09:30:00Z")]);
    await hoursLater("2026-12-14T14:00:00Z");
    fake.customerService.fault = () => undefined;
    expect(await callSync("run-3")).toBe(200);
    expect(await savedIds()).toContain("msg_missed");
    expect(await readSummaries()).toEqual([]);
  });

  it("a connection without the scope of messages is said on the page", async () => {
    fake.customerService.fault = () => ({ carriedOut: false, reply: 403 });
    expect(await callSync("run-1")).toBe(500);
    const list = () =>
      getThreadList(ANNA, "MESSAGES", { filter: "open", q: "", sort: "filed" });
    expect((await list()).access).toBe("NO_SCOPE");
    fake.customerService.fault = () => undefined;
    expect(await callSync("run-2")).toBe(200);
    expect((await list()).access).toBe("OK");
  });
});

const proposalFor = (
  forMessageId: string,
  status: NonNullable<CustomerThread["proposal"]>["status"],
): NonNullable<CustomerThread["proposal"]> => ({
  subjectKey: `thread_msg_x_m_${forMessageId}_reply`,
  forMessageId,
  status,
  since: "2026-12-14T07:06:00.000Z",
  templateId: null,
  variantId: null,
  variantSource: null,
});

async function callSync(messageId: string): Promise<number> {
  const { status } = await callRouteWithRequest(
    syncRoute as RouteHandler,
    signedQstashRequest(
      "http://localhost:3000/api/jobs/customer-service-sync",
      {},
      undefined,
      { messageId, retried: 0 },
    ),
  );
  return status;
}
