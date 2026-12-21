import type {
  PageQuery,
  ThreadSource,
  ThreadTab,
} from "@/modules/customer-service/schemas";
import { TAB_PATHS } from "@/modules/customer-service/schemas";

export const PAGE_PATH = "/admin-panel/customer-service";

const PATH_OF_TAB: Record<ThreadTab, keyof typeof TAB_PATHS> = {
  MESSAGES: "messages",
  DISPUTES: "disputes",
  CLAIMS: "claims",
};

/** The address of a tab with a query. Values that are the default stay out, so the address stays short. */
export function pageHref(
  tab: ThreadTab,
  query: Partial<PageQuery> = {},
  base: string = PAGE_PATH,
): string {
  const search = new URLSearchParams();
  if (query.thread) search.set("thread", query.thread);
  if (query.filter && query.filter !== "open")
    search.set("filter", query.filter);
  if (query.q) search.set("q", query.q);
  if (tab === "CLAIMS" && query.sort && query.sort !== "filed")
    search.set("sort", query.sort);
  const text = search.toString();
  return `${base}/${PATH_OF_TAB[tab]}${text ? `?${text}` : ""}`;
}

/**
 * The source and the Allegro id of a thread from its document id. `threadIdOf` writes every character other than
 * letters, digits and "-" as `_{hex}_`, so the underscores of an id always come in such pairs and this undoes it exactly.
 * The browser needs it for `claimSubjectKey`, which takes the reference and not the id.
 */
export function threadRefOf(threadId: string): {
  source: ThreadSource;
  allegroId: string;
} {
  const separator = threadId.indexOf("_");
  const source =
    threadId.slice(0, separator) === "msg" ? "MESSAGING" : "ISSUES";
  const allegroId = threadId
    .slice(separator + 1)
    .replace(/_([0-9a-f]+)_/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    );
  return { source, allegroId };
}
