import type { PageQuery, ThreadTab } from "@/modules/customer-service/schemas";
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

export { threadRefOf } from "@/modules/customer-service/proposalKeys";
