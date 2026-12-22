import "server-only";

import type { Actor } from "@/server/auth/permissions";
import { personOf } from "@/server/background-actions/service";
import { redis } from "@/server/redis";
import type { Person } from "../types";
import type { PersonActor } from "./outgoing";
import { openedKey } from "./summary";

const OPENED_S = 2 * 60;

/** `customerService:opened:{thread}`: who has the thread open, by user id. */
type Opened = Record<string, { name: string; at: number }>;

const someoneElse = (opened: Opened | null, userId: string): string | null =>
  Object.entries(opened ?? {}).find(
    ([id, { at }]) => id !== userId && at > Date.now() - OPENED_S * 1000,
  )?.[1].name ?? null;

/** Two people at the same moment may overwrite each other. The next minute brings the lost one back. */
export async function markOpened(
  actor: PersonActor,
  threadId: string,
): Promise<string | null> {
  const key = openedKey(threadId);
  const [opened, { name }] = await Promise.all([
    redis.get<Opened>(key),
    personOf(actor),
  ]);
  await redis.set(
    key,
    { ...opened, [actor.userId]: { name, at: Date.now() } },
    { ex: OPENED_S },
  );
  return someoneElse(opened, actor.userId);
}

/** For every thread the first name of someone else who has it open, or null. */
export async function readOpenedBy(
  actor: Actor,
  threadIds: string[],
): Promise<Map<string, string | null>> {
  if (threadIds.length === 0) return new Map();
  const viewer = actor.kind === "user" ? actor.userId : "";
  const opened = await redis.mget<(Opened | null)[]>(threadIds.map(openedKey));
  return new Map(
    threadIds.map((id, index) => [id, someoneElse(opened[index], viewer)]),
  );
}

/** "Ty" for the person who looks, else the first name. */
export async function personFor(actor: Actor, userId: string): Promise<Person> {
  if (actor.kind === "user" && actor.userId === userId)
    return { id: userId, name: "Ty" };
  const { name } = await personOf({ kind: "user", userId, role: "VERIFIED" });
  return { id: userId, name };
}
