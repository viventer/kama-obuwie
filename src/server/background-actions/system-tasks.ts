import "server-only";

/**
 * A failed run of an automatic task (spec §3.6): one entry per `key`, its repeat count grows once per `runId`.
 * A failure of the report itself is only logged and never changes the result of the task.
 */
export async function reportTaskFailure(
  _key: string,
  _failure: { title: string; reason: string; runId: string },
): Promise<void> {
  throw new Error("not implemented");
}

/** A whole successful run: removes the entry of the task. */
export async function reportTaskSuccess(_key: string): Promise<void> {
  throw new Error("not implemented");
}
