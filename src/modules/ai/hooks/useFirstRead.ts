import { useEffect, useState } from "react";
import type { AiProposalControls } from "./useAiProposal";

/** Then the field works also without an answer. */
const FIRST_READ_MS = 5_000;

/**
 * For a field that is opened again, e.g. after another stage, when `initial` is older than what was generated since:
 * true until `useAiProposal` has read it. Before that the bar could offer a second paid generation.
 */
export function useFirstRead(
  { versions }: Pick<AiProposalControls, "versions">,
  isOld: () => boolean,
): boolean {
  // Every read brings a new list of versions.
  const [beforeRead, setBeforeRead] = useState(() =>
    isOld() ? versions : null,
  );
  useEffect(() => {
    const timer = setTimeout(() => setBeforeRead(null), FIRST_READ_MS);
    return () => clearTimeout(timer);
  }, []);
  return beforeRead === versions;
}
