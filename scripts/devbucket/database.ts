const STACK_ID = /^dvb-kama-obuwie-[a-z0-9]+$/;

/** The only Firestore database that belongs to a stack. Its name comes from the stack id, so it survives a rename. */
export function ownDatabaseId(stackId: string): string {
  if (!STACK_ID.test(stackId))
    throw new Error(`Refusing: ${stackId} is not a kama-obuwie stack.`);
  return `e2e-${stackId}`;
}

/** The database that destroy may delete, null when the stack has none. Refuses (default) and databases of other stacks. */
export function databaseToDelete(
  stackId: string,
  savedId: string | undefined,
): string | null {
  const own = ownDatabaseId(stackId);
  if (savedId === undefined) return null;
  if (savedId !== own)
    throw new Error(
      `Refusing to delete ${savedId}: this stack created ${own}.`,
    );
  return own;
}
