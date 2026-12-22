import "server-only";

import { randomUUID } from "node:crypto";
import { AllegroError } from "@/integrations/allegro/client";
import { type AllegroIssue, fetchIssues } from "@/integrations/allegro/issues";
import {
  type AllegroMessageThread,
  fetchMessageThreads,
} from "@/integrations/allegro/messaging";
import { getPolandDateString } from "@/lib/datetime";
import { mapWithConcurrency } from "@/modules/offers/concurrency";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { redis } from "@/server/redis";
import { threadIdOf } from "../proposalKeys";
import type { CustomerThread } from "../schemas";
import { isSyncTime } from "./dates";
import { requestReply } from "./proposals";
import {
  listedFacts,
  readAndSave,
  type ThreadToRead,
  tabOfIssue,
} from "./readings";
import { isRunning } from "./state";
import {
  type LastSync,
  readLastSync,
  refreshSummary,
  saveLastSync,
} from "./summary";
import {
  changeThread,
  readOpenThreads,
  readThreadsById,
  removeFinishedThreads,
} from "./threads";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The clock of Allegro is not ours, and a thread read twice changes nothing. */
const OVERLAP_MS = 5 * MINUTE;
/**
 * The first run reads only conversations from this time, so old "dziękuję" of buyers do not fill the list and cost no AI
 * calls. Running discussions and claims are read whatever their age.
 */
const FIRST_RUN_MS = 14 * DAY;
/** Finished threads are kept this long (spec §5). */
const KEPT_MS = 90 * DAY;
/** Cloud Run stops a request after 5 minutes. What is left waits for the next run. */
const TIME_LIMIT_MS = 3.5 * MINUTE;
/** `onResult` of the task may have failed (spec §5). */
const GENERATING_LIMIT_MS = 3 * MINUTE;
const READS_AT_ONCE = 4;
const SYNC_LOCK = "customerService:syncLock";
/** Longer than a run, which Cloud Run stops after 5 minutes. A run that died frees the lock after it. */
const SYNC_LOCK_S = 6 * 60;
const RELEASE = `
if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) end
return 0
`;
/** Only stops an endless loop. */
const MAX_PAGES = 500;

/**
 * One run (spec §3.1): reads what changed since the last success, saves the threads, asks for the missing proposals and
 * refreshes the indicator. Does nothing outside 7:00–21:00 Polish time.
 *
 * It must not import `service.ts` nor any function that sends something to a buyer (K3).
 */
export async function syncCustomerService(
  actor: Actor,
): Promise<{ skipped: boolean; threads: number }> {
  authorize(actor, "panel.access");
  const startedAt = new Date();
  if (!isSyncTime(startedAt)) return { skipped: true, threads: 0 };
  // Two runs at once (a late schedule, a retry of QStash) would read the same threads and ask AI twice.
  const token = randomUUID();
  if (!(await redis.set(SYNC_LOCK, token, { nx: true, ex: SYNC_LOCK_S })))
    return { skipped: true, threads: 0 };
  try {
    return await run(actor, startedAt);
  } finally {
    await redis
      .eval(RELEASE, [SYNC_LOCK], [token])
      .catch((error) => logError("customerService.sync.unlock", error));
  }
}

async function run(
  actor: Actor,
  startedAt: Date,
): Promise<{ skipped: boolean; threads: number }> {
  const deadline = startedAt.getTime() + TIME_LIMIT_MS;

  const last = await readLastSync();
  const toRead = await findChanged(last, startedAt);
  const { saved, gone, retry } = await readAll(toRead, deadline);
  // One or two are odd threads, which wait in `retry`. When nothing at all can be read, a person has to know. Threads gone
  // from Allegro are no failure: counting them would stop every later run, since open ones are read again each time.
  if (saved === 0 && toRead.length - gone >= 3)
    throw new AppError("EXTERNAL", "Nie udało się odczytać rozmów z Allegro.");

  const today = getPolandDateString(startedAt);
  if (!last.at || getPolandDateString(new Date(last.at)) !== today)
    await cleanUp(startedAt);
  await saveLastSync({ at: startedAt.toISOString(), hasScope: true, retry });
  await refreshSummary();
  await prepareProposals(actor, deadline);
  return { skipped: false, threads: saved };
}

async function findChanged(
  last: LastSync,
  startedAt: Date,
): Promise<ThreadToRead[]> {
  const since = last.at
    ? Date.parse(last.at) - OVERLAP_MS
    : startedAt.getTime() - FIRST_RUN_MS;
  try {
    const messaging = await listMessaging(since);
    const issues = await listIssues(since, startedAt.getTime() - KEPT_MS);
    const running = (await readOpenThreads()).filter(
      // The end of these comes without a message. An issue on the list has already been compared.
      (thread) => isRunning(thread) && !issues.listed.has(thread.id),
    );
    const all = [...messaging, ...issues.changed, ...running, ...last.retry];
    return [
      ...new Map(
        all.map(({ source, allegroId }) => [
          threadIdOf({ source, allegroId }),
          { source, allegroId },
        ]),
      ).values(),
    ];
  } catch (error) {
    if (!(error instanceof AllegroError) || error.status !== 403) throw error;
    await saveLastSync({ ...last, hasScope: false });
    throw new AppError(
      "EXTERNAL",
      "Połączenie z Allegro nie obejmuje wiadomości. Połącz konto ponownie.",
    );
  }
}

/** The list is sorted by the last message of anybody, the newest first. */
async function listMessaging(since: number): Promise<ThreadToRead[]> {
  const changed: AllegroMessageThread[] = [];
  let pageId: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { items, unreadable, nextPageId } = await fetchMessageThreads(pageId);
    checkReadable(items.length, unreadable);
    const recent = items.filter(
      ({ lastMessageDateTime }) =>
        !lastMessageDateTime || Date.parse(lastMessageDateTime) >= since,
    );
    changed.push(...recent);
    if (recent.length < items.length || !nextPageId) break;
    pageId = nextPageId;
  }
  return changed.map(({ id }) => ({ source: "MESSAGING", allegroId: id }));
}

const RUNNING_STATUSES = ["DISPUTE_ONGOING", "CLAIM_SUBMITTED"];

/** The list is sorted by the opening, so it is read whole for the time we keep, and the running ones of any age. */
async function listIssues(
  since: number,
  openedAfter: number,
): Promise<{ listed: Set<string>; changed: ThreadToRead[] }> {
  const issues = new Map<string, AllegroIssue>();
  for (const statuses of [undefined, RUNNING_STATUSES]) {
    let offset = 0;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const answer = await fetchIssues({ offset, statuses });
      checkReadable(answer.items.length, answer.unreadable);
      for (const issue of answer.items)
        issues.set(
          threadIdOf({ source: "ISSUES", allegroId: issue.id }),
          issue,
        );
      const isOlder = answer.items.some(
        ({ openedDate }) => Date.parse(openedDate) < openedAfter,
      );
      if (answer.isLast || (!statuses && isOlder)) break;
      offset += answer.items.length + answer.unreadable;
    }
  }
  const saved = await readThreadsById([...issues.keys()]);
  const changed = [...issues].filter(([id, issue]) =>
    isChanged(issue, saved.get(id), since),
  );
  return {
    listed: new Set(issues.keys()),
    changed: changed.map(([, { id }]) => ({ source: "ISSUES", allegroId: id })),
  };
}

function isChanged(
  issue: AllegroIssue,
  saved: CustomerThread | undefined,
  since: number,
): boolean {
  const lastMessageAt = issue.chat?.lastMessage?.createdAt;
  if (!lastMessageAt || Date.parse(lastMessageAt) >= since) return true;
  if (!saved)
    return isRunning({
      tab: tabOfIssue(issue),
      allegroStatus: issue.currentState.status,
    });
  try {
    const listed = listedFacts(issue);
    return (
      saved.allegroStatus !== listed.allegroStatus ||
      saved.decisionDueDate !== listed.decisionDueDate ||
      saved.isFreeReturnAvailable !== listed.isFreeReturnAvailable
    );
  } catch {
    // A date that cannot be read: the reading of this one issue fails and is reported.
    return true;
  }
}

/** One odd entry is left out and logged. A page of only odd ones means that Allegro has changed the answer. */
function checkReadable(readable: number, unreadable: number): void {
  if (unreadable === 0) return;
  const error = new AppError(
    "EXTERNAL",
    "Nie udało się odczytać listy rozmów z Allegro.",
  );
  if (readable === 0) throw error;
  logCount("customerService.sync.unreadableEntries", unreadable);
}

const logCount = (operation: string, count: number) =>
  logError(operation, new Error(`count: ${count}`));

/** One thread that cannot be read does not stop the others: it is logged by its id and read again in the next run. */
async function readAll(
  threads: ThreadToRead[],
  deadline: number,
): Promise<{ saved: number; gone: number; retry: ThreadToRead[] }> {
  const retry: ThreadToRead[] = [];
  let saved = 0;
  let gone = 0;
  await mapWithConcurrency(threads, READS_AT_ONCE, async (thread) => {
    if (Date.now() > deadline) return void retry.push(thread);
    try {
      const unreadable = await readAndSave(thread);
      saved += 1;
      if (unreadable > 0) {
        logCount("customerService.sync.unreadableMessages", unreadable);
        retry.push(thread);
      }
    } catch (error) {
      logError("customerService.sync.thread", error, threadIdOf(thread));
      // Gone from Allegro: another reading gives the same.
      if (error instanceof AllegroError && error.status === 404) gone += 1;
      else retry.push(thread);
    }
  });
  return { saved, gone, retry };
}

/** Once a day, in the first run. A failure waits for the next day. */
async function cleanUp(now: Date): Promise<void> {
  try {
    await removeFinishedThreads(new Date(now.getTime() - KEPT_MS));
  } catch (error) {
    logError("customerService.cleanUp", error);
  }
}

/**
 * Asks AI for a reply to every last message of a buyer that has none. LIMIT is tried again in every run, ERROR only by a
 * person (K25). Whatever happens here, the conversations are already saved, so it is no failure of the run.
 */
async function prepareProposals(actor: Actor, deadline: number): Promise<void> {
  const waiting = (await readOpenThreads())
    .filter(
      ({ state, lastMessageFrom }) =>
        state === "TO_REPLY" && lastMessageFrom === "BUYER",
    )
    .sort((a, b) => Date.parse(a.lastMessageAt) - Date.parse(b.lastMessageAt));
  for (const { id, proposal, lastMessageId } of waiting) {
    if (Date.now() > deadline) return;
    const current = proposal?.forMessageId === lastMessageId ? proposal : null;
    try {
      if (current?.status === "GENERATING") await endLostGeneration(id);
      if (current && current.status !== "LIMIT") continue;
      const { status } = await requestReply(actor, id, { currentText: null });
      // The next ones would get the same answer. They are tried again in the next run.
      if (status === "LIMIT") return;
    } catch (error) {
      logError("customerService.sync.proposal", error, id);
    }
  }
}

const endLostGeneration = (threadId: string): Promise<void> =>
  changeThread(threadId, ({ proposal }) =>
    proposal?.status === "GENERATING" &&
    Date.parse(proposal.since) < Date.now() - GENERATING_LIMIT_MS
      ? {
          proposal: {
            ...proposal,
            status: "ERROR",
            since: new Date().toISOString(),
          },
        }
      : null,
  );
