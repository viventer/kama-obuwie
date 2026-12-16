import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSaveQueue,
  type SaveAnswer,
  type SaveStatus,
} from "@/modules/drafts/saveQueue";

type Answer = SaveAnswer<{ revision: number }>;

/** A document on a "server" that refuses an old revision. `next` replaces single answers. */
function setUp() {
  let revision = 1;
  const sent: string[] = [];
  const statuses: SaveStatus["kind"][] = [];
  const next: Array<() => Promise<Answer>> = [];
  const accept = async (from: number): Promise<Answer> => {
    if (from !== revision) return { ok: false, conflict: true, message: "old" };
    revision += 1;
    return { ok: true, data: { revision } };
  };
  const queue = createSaveQueue<string, { revision: number }>({
    revision,
    delayMs: 600,
    send: async (change, from) => {
      sent.push(`${change}@${from}`);
      return next.shift()?.() ?? accept(from);
    },
    onStatus: ({ kind }) => statuses.push(kind),
    onSaved: () => {},
  });
  return {
    queue,
    sent,
    next,
    accept,
    last: () => statuses.at(-1),
    changeElsewhere: () => {
      revision += 1;
    },
  };
}
const refuse = async (): Promise<Answer> => ({
  ok: false,
  conflict: false,
  message: "no",
});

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
    const { queue, sent, next, accept } = setUp();
    let answer = () => {};
    next.push(
      () =>
        new Promise((resolve) => {
          answer = () => resolve(accept(1));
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

  it("treats a lost answer as a refusal", async () => {
    const { queue, next, last } = setUp();
    next.push(() => Promise.reject(new Error("offline")));
    void queue.save("titles", "a");
    expect(await queue.flush()).toBe(false);
    expect(last()).toBe("failed");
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
    const { queue, next, accept } = setUp();
    void queue.save("titles", "a");
    expect(await queue.run(accept)).toEqual({
      ok: true,
      data: { revision: 3 },
    });

    next.push(refuse);
    void queue.save("titles", "b");
    const operation = vi.fn(accept);
    expect(await queue.run(operation)).toBeNull();
    expect(operation).not.toHaveBeenCalled();
  });
});
