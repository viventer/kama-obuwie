import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import type { CustomerThread } from "@/modules/customer-service/schemas";
import {
  addWorkingDays,
  firstReplyDue,
  isStale,
  isSyncTime,
  reminderTime,
} from "@/modules/customer-service/server/dates";
import {
  countTabs,
  previewOf,
  type SavedThread,
} from "@/modules/customer-service/server/queue";
import { mergeReading } from "@/modules/customer-service/server/state";
import { buildThread } from "../../../fixtures/customer-thread";

// K1, K8
it("keeps Polish hours in winter, in summer and on the days when the clocks change", () => {
  expect(reminderTime("2026-12-15")).toBe("2026-12-15T06:00:00.000Z");
  expect(reminderTime("2027-03-27")).toBe("2027-03-27T06:00:00.000Z");
  expect(reminderTime("2027-03-28")).toBe("2027-03-28T05:00:00.000Z");
  expect(reminderTime("2027-10-30")).toBe("2027-10-30T05:00:00.000Z");
  expect(reminderTime("2027-10-31")).toBe("2027-10-31T06:00:00.000Z");

  const at = (time: string) => isSyncTime(new Date(time));
  expect(at("2026-12-14T05:59:59Z")).toBe(false);
  expect(at("2026-12-14T06:00:00Z")).toBe(true);
  expect(at("2026-12-14T20:00:30Z")).toBe(true);
  expect(at("2026-12-14T20:01:00Z")).toBe(false);
  expect(at("2027-07-14T05:00:00Z")).toBe(true);
});

it("counts the 45 minutes without news only in working hours", () => {
  const stale = (last: string, now: string) => isStale(last, new Date(now));
  // The last run of the evening is still fresh at 7:40, also after the weekend night when the clocks change.
  expect(stale("2026-12-13T20:00:00Z", "2026-12-14T06:40:00Z")).toBe(false);
  expect(stale("2026-12-13T20:00:00Z", "2026-12-14T06:50:00Z")).toBe(true);
  expect(stale("2027-03-27T20:00:00Z", "2027-03-28T05:40:00Z")).toBe(false);
  // At night a failure of the afternoon is still a failure.
  expect(stale("2026-12-14T14:00:00Z", "2026-12-14T23:30:00Z")).toBe(true);
  expect(stale("2026-12-10T20:00:00Z", "2026-12-14T06:10:00Z")).toBe(true);
});

// K10
it("skips weekends and Polish holidays in working days, 24 December too", () => {
  expect(addWorkingDays("2026-12-22", -2)).toBe("2026-12-18");
  expect(addWorkingDays("2026-12-28", -2)).toBe("2026-12-22");
  expect(addWorkingDays("2026-12-25", -2)).toBe("2026-12-22");
  // Friday evening: 24 hours of working days end on Monday evening.
  expect(firstReplyDue("2026-12-11T16:40:00Z")).toBe(
    "2026-12-14T16:40:00.000Z",
  );
  // On Saturday they start on Monday at midnight.
  expect(firstReplyDue("2026-12-12T10:00:00Z")).toBe(
    "2026-12-14T23:00:00.000Z",
  );
});

const reading = (facts: Partial<CustomerThread>, ids: string[]) => ({
  facts: buildThread(facts),
  messageIds: new Set(ids),
});
const BUYER_AGAIN = {
  lastMessageId: "m3",
  lastMessageAt: "2026-12-14T09:00:00.000Z",
};

// K2, K22
it("a new message of the buyer brings a thread back and drops the old proposal, whatever was marked", () => {
  const proposal: CustomerThread["proposal"] = {
    subjectKey: "thread_msg_t1_m_m1_reply",
    forMessageId: "m1",
    status: "READY",
    since: "2026-12-14T07:06:00.000Z",
    templateId: null,
    variantId: null,
    variantSource: null,
  };
  for (const state of [
    "RESOLVED",
    "NO_REPLY_NEEDED",
    "REMINDER",
    "CLOSED",
  ] as const) {
    const saved = buildThread({
      state,
      proposal,
      reminderAt: state === "REMINDER" ? "2026-12-16T06:00:00.000Z" : null,
      note: { text: "Zadzwonić", by: "anna", at: "2026-12-14T08:00:00.000Z" },
    });
    expect(
      mergeReading(saved, reading(BUYER_AGAIN, ["m1", "m3"])),
    ).toMatchObject({
      state: "TO_REPLY",
      reminderAt: null,
      proposal: null,
      note: { text: "Zadzwonić" },
    });
    // The same messages again change nothing. A closed one that is open again is a new case.
    if (state !== "CLOSED")
      expect(mergeReading(saved, reading({}, ["m1"]))).toEqual(saved);
  }
});

// K2
it("an answer from Sales Center ends a message but not a discussion, and an end in Allegro closes both", () => {
  const ours = {
    lastMessageId: "m2",
    lastMessageAt: "2026-12-14T08:00:00.000Z",
    lastMessageFrom: "SELLER",
  } as const;
  const after = (facts: Partial<CustomerThread>) =>
    mergeReading(
      buildThread({ tab: facts.tab }),
      reading({ ...ours, ...facts }, ["m1", "m2"]),
    ).state;
  expect(after({ tab: "MESSAGES" })).toBe("RESOLVED");
  expect(after({ tab: "DISPUTES" })).toBe("TO_REPLY");
  expect(after({ tab: "CLAIMS", allegroStatus: "CLAIM_SUBMITTED" })).toBe(
    "TO_REPLY",
  );
  expect(after({ tab: "DISPUTES", allegroStatus: "CLOSED" })).toBe("CLOSED");
  expect(after({ tab: "DISPUTES", allegroStatus: "DISPUTE_CLOSED" })).toBe(
    "CLOSED",
  );
});

it("a conversation in which Allegro does not show our new message yet does not bring back the older state", () => {
  const saved = buildThread({
    state: "RESOLVED",
    lastMessageId: "ours-1",
    lastMessageAt: "2026-12-14T09:20:00.000Z",
    lastMessageFrom: "SELLER",
    hasOurReply: true,
  });
  expect(mergeReading(saved, reading({}, ["m1"]))).toEqual(saved);
  // Our clock was ahead of Allegro's: the buyer did write after us, although the saved time is later.
  const answer = {
    lastMessageId: "m3",
    lastMessageAt: "2026-12-14T09:19:59.000Z",
  };
  expect(
    mergeReading(saved, reading(answer, ["m1", "ours-1", "m3"])).state,
  ).toBe("TO_REPLY");
});

// K13
it("counts what waits today, an urgent claim also with a later reminder, and shows it first", () => {
  const now = new Date("2026-12-14T09:21:00Z");
  const thread = (
    id: string,
    fields: Partial<CustomerThread>,
  ): SavedThread => ({ ...buildThread(fields), id });
  const later = {
    state: "REMINDER",
    reminderAt: reminderTime("2026-12-18"),
  } as const;
  const claim = {
    tab: "CLAIMS",
    source: "ISSUES",
    allegroStatus: "CLAIM_SUBMITTED",
  } as const;
  const due = (day: string) => ({
    ...claim,
    decisionDueDate: `${day}T22:59:00.000Z`,
  });
  const progress = {
    resolution: "REFUND",
    partialAmount: null,
    returnMethod: "RETURN_NOT_REQUIRED",
    messageId: "m2",
    decidedAt: null,
  } as const;
  const threads = [
    thread("later", later),
    thread("today", {
      state: "REMINDER",
      reminderAt: reminderTime("2026-12-14"),
    }),
    thread("old", { lastMessageAt: "2026-12-10T09:00:00.000Z" }),
    thread("urgent", { ...due("2026-12-17"), ...later }),
    thread("not-urgent", { ...due("2026-12-18"), ...later }),
    thread("unfinished", {
      ...due("2026-12-28"),
      ...later,
      claimProgress: progress,
    }),
    thread("discussion", { tab: "DISPUTES" }),
    thread("answered", { tab: "DISPUTES", hasOurReply: true }),
    thread("resolved", { state: "RESOLVED" }),
  ];
  expect(countTabs(threads, now)).toEqual({
    MESSAGES: { count: 2, isUrgent: false },
    DISPUTES: { count: 2, isUrgent: false },
    CLAIMS: { count: 2, isUrgent: true },
  });
  expect(
    previewOf(threads, now).map(({ thread: { id }, why }) => [id, why.kind]),
  ).toEqual([
    ["urgent", "CLAIM_DUE"],
    ["discussion", "FIRST_REPLY"],
    ["old", "WAITING"],
    ["today", "REMINDER"],
    ["answered", "WAITING"],
    ["unfinished", "UNFINISHED"],
  ]);
});

// K3
it("the sync cannot reach the code that sends to a buyer", () => {
  const src = join(process.cwd(), "src");
  const resolve = (from: string, name: string): string | null => {
    const base = name.startsWith("@/")
      ? join(src, name.slice(2))
      : name.startsWith(".")
        ? join(dirname(from), name)
        : null;
    return (
      [".ts", ".tsx", "/index.ts"]
        .map((end) => `${base}${end}`)
        .find((file) => base && existsSync(file)) ?? null
    );
  };
  const reached = new Set<string>();
  const visit = (file: string): void => {
    if (reached.has(file)) return;
    reached.add(file);
    for (const [, name] of readFileSync(file, "utf8").matchAll(
      /(?:from|import\()\s*"([^"]+)"/g,
    )) {
      const next = resolve(file, name);
      if (next) visit(next);
    }
  };
  const server = join(src, "modules/customer-service/server");
  visit(join(server, "sync.ts"));

  expect(reached).toContain(join(server, "readings.ts"));
  // The clients hold reads and writes in one file, so what counts is who names a write.
  const senders = [...reached].filter(
    (file) =>
      !file.includes("/integrations/allegro/") &&
      /sendThreadMessage|sendIssueMessage|acceptIssueClaim|markThreadRead/.test(
        readFileSync(file, "utf8"),
      ),
  );
  expect(senders).toEqual([]);
});
