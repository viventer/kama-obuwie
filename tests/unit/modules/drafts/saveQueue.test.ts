import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveBasis } from "@/modules/drafts/action-schemas";
import { saveVerdict } from "@/modules/drafts/revision";
import {
  createSaveQueue,
  type SaveAnswer,
  type SaveStatus,
} from "@/modules/drafts/saveQueue";

type Answer = SaveAnswer<{ revision: number }>;

/** A document on a "server" that asks `saveVerdict`, as the services do. `next` replaces single answers. */
function setUp() {
  const document: { revision: number; lastSaveId?: string } = { revision: 1 };
  const sent: string[] = [];
  const written: string[] = [];
  const statuses: SaveStatus["kind"][] = [];
  const next: Array<(write: () => Answer) => Promise<Answer>> = [];
  const write = (change: string, basis: SaveBasis): Answer => {
    const verdict = saveVerdict(document, basis);
    if (verdict === "stale")
      return { ok: false, reason: "conflict", message: "old" };
    if (verdict === "apply") {
      document.revision += 1;
      document.lastSaveId = basis.saveId;
      written.push(change);
    }
    return { ok: true, data: { revision: document.revision } };
  };
  const send = async (change: string, basis: SaveBasis) => {
    sent.push(`${change}@${basis.revision}`);
    const answer = () => write(change, basis);
    return next.shift()?.(answer) ?? answer();
  };
  const queue = createSaveQueue<string, { revision: number }>({
    revision: 1,
    windowId: "7c4d8a3e-0c55-4c8e-9b1f-0f3f5d1c2a11",
    delayMs: 600,
    send,
    onStatus: ({ kind }) => statuses.push(kind),
    onSaved: () => {},
  });
  return {
    queue,
    sent,
    written,
    next,
    run: (key: string) => queue.run(key, (basis) => send(key, basis)),
    last: () => statuses.at(-1),
    changeElsewhere: () => {
      document.revision += 1;
      document.lastSaveId = undefined;
    },
  };
}
const refuse = async (): Promise<Answer> => ({
  ok: false,
  reason: "refused",
  message: "no",
});
/** The server saves, and the connection breaks before its answer. */
const loseAnswer = async (write: () => Answer): Promise<Answer> => {
  write();
  throw new Error("offline");
};

describe("createSaveQueue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("joins typing into one save and sends the next ones in order with the newest revision", async () => {
    const { queue, sent, last } = setUp();
    const first = queue.save("titles", "a");
    const second = queue.save("titles", "ab");
    const other = queue.save("basics", "x");
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(600);
    expect(await Promise.all([first, second, other])).toEqual([
      true,
      true,
      true,
    ]);
    expect(sent).toEqual(["ab@1", "x@2"]);
    expect(last()).toBe("saved");
  });

  it("saves what was typed during a save after it", async () => {
    const { queue, sent, next } = setUp();
    let answer = () => {};
    next.push(
      (write) =>
        new Promise((resolve) => {
          answer = () => resolve(write());
        }),
    );
    void queue.save("titles", "a");
    const flushed = queue.flush();
    await vi.advanceTimersByTimeAsync(0);
    const later = queue.save("titles", "ab");
    expect(sent).toEqual(["a@1"]);
    answer();
    expect(await flushed).toBe(true);
    expect(await later).toBe(true);
    expect(sent).toEqual(["a@1", "ab@2"]);
  });

  it("keeps a refused change for the retry and does not hold back another stage", async () => {
    const { queue, sent, next, last } = setUp();
    next.push(refuse);
    const titles = queue.save("titles", "a");
    const basics = queue.save("basics", "x");
    expect(await queue.flush()).toBe(false);
    expect(await Promise.all([titles, basics])).toEqual([false, true]);
    expect([last(), queue.hasUnsaved()]).toEqual(["failed", true]);

    expect(await queue.retry()).toBe(true);
    expect(sent).toEqual(["a@1", "x@1", "a@2"]);
    expect([last(), queue.hasUnsaved()]).toEqual(["saved", false]);
  });

  it("sends the same save again after a lost answer, and the server writes it once", async () => {
    const { queue, sent, written, next, last } = setUp();
    next.push(loseAnswer);
    void queue.save("titles", "a");
    expect(await queue.flush()).toBe(false);
    expect(last()).toBe("failed");

    expect(await queue.retry()).toBe(true);
    expect(sent).toEqual(["a@1", "a@1"]);
    expect(written).toEqual(["a"]);
    void queue.save("titles", "ab");
    expect(await queue.flush()).toBe(true);
    expect(written).toEqual(["a", "ab"]);
  });

  it.each([
    ["the same stage", "titles"],
    ["another stage", "basics"],
  ])("saves newer data of %s after lost answers", async (_name, key) => {
    const { queue, written, next, last } = setUp();
    next.push(loseAnswer, loseAnswer);
    void queue.save("titles", "a");
    await queue.flush();
    void queue.save("titles", "ab");
    await queue.flush();
    void queue.save(key, "abc");
    expect(await queue.flush()).toBe(true);
    expect(written.slice(0, 2)).toEqual(["a", "ab"]);
    expect(written).toContain("abc");
    expect([last(), queue.hasUnsaved()]).toEqual(["saved", false]);
  });

  it("finds a change of another window also after a lost answer", async () => {
    const { queue, written, next, last, changeElsewhere } = setUp();
    next.push(loseAnswer);
    void queue.save("titles", "a");
    await queue.flush();
    changeElsewhere();
    void queue.save("titles", "ab");
    expect(await queue.flush()).toBe(false);
    expect([last(), written]).toEqual(["conflict", ["a"]]);
  });

  it("stops for good after a conflict", async () => {
    const { queue, sent, last, changeElsewhere } = setUp();
    changeElsewhere();
    const save = queue.save("titles", "a");
    expect(await queue.flush()).toBe(false);
    expect(await save).toBe(false);
    expect(await queue.save("titles", "ab")).toBe(false);
    expect(await queue.retry()).toBe(false);
    expect(sent).toEqual(["a@1"]);
    expect(last()).toBe("conflict");
  });

  it("runs another operation after the waiting changes, or not at all", async () => {
    const { queue, run, sent, next } = setUp();
    void queue.save("titles", "a");
    expect(await run("done")).toEqual({ ok: true, data: { revision: 3 } });

    next.push(refuse);
    void queue.save("titles", "b");
    expect(await run("undo")).toBeNull();
    expect(sent).toEqual(["a@1", "done@2", "b@3"]);
  });

  it("does an operation once when its answer got lost", async () => {
    const { run, written, next } = setUp();
    next.push(loseAnswer);
    expect(await run("publish")).toMatchObject({ reason: "unknown" });
    expect(await run("publish")).toMatchObject({ ok: true });
    expect(written).toEqual(["publish"]);
  });

  it("takes the document read again only when nothing waits and it is not older", async () => {
    const { queue } = setUp();
    void queue.save("titles", "a");
    expect(queue.reset(5)).toBe(false);
    await queue.flush();
    expect([queue.reset(1), queue.reset(2), queue.reset(5)]).toEqual([
      false,
      true,
      true,
    ]);
  });

  it("sends nothing after the card is closed", async () => {
    const { queue, sent, next } = setUp();
    next.push(refuse);
    void queue.save("titles", "a");
    await queue.flush();
    queue.close();
    expect(await queue.save("titles", "ab")).toBe(false);
    expect(await queue.retry()).toBe(false);
    await vi.advanceTimersByTimeAsync(600);
    expect(sent).toEqual(["a@1"]);
  });
});
