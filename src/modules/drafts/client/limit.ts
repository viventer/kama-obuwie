/** Runs at most `count` of the given jobs at once, in the order given. */
export function createLimit(count: number) {
  let running = 0;
  const waiting: Array<() => void> = [];
  return async <T>(job: () => Promise<T>): Promise<T> => {
    if (running === count)
      await new Promise<void>((resolve) => waiting.push(resolve));
    else running += 1;
    try {
      return await job();
    } finally {
      // The place goes straight to the next job, so no new one can take it in between.
      const next = waiting.shift();
      if (next) next();
      else running -= 1;
    }
  };
}
