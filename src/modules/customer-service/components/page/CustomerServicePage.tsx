import type { ReactNode } from "react";
import type {
  ClaimSort,
  ListFilter,
  ThreadTab,
} from "@/modules/customer-service/schemas";
import type { ThreadListView } from "@/modules/customer-service/types";
import { NoScope, NothingToDo } from "./EmptyStates";
import PageHeader from "./PageHeader";
import Queue, { type QueueLinks } from "./Queue";

/**
 * The layout of the page: the head and the tabs, the queue on the left and the open thread (`children`) on the right.
 * The same component draws the real page and the preview of its states.
 */
export default function CustomerServicePage({
  tab,
  filter,
  sort,
  q,
  list,
  now,
  links,
  tabHref,
  connectHref,
  children,
}: {
  tab: ThreadTab;
  filter: ListFilter;
  sort: ClaimSort;
  q: string;
  list: ThreadListView;
  now: string;
  links: QueueLinks;
  tabHref: (tab: ThreadTab) => string;
  connectHref: string;
  /** The open thread, or a skeleton while it is read. */
  children: ReactNode;
}) {
  const isNothingToDo =
    list.access === "OK" &&
    filter === "open" &&
    q.trim() === "" &&
    list.rows.length === 0 &&
    list.selectedId === null;
  return (
    <div>
      <PageHeader tab={tab} list={list} tabHref={tabHref} />
      {list.access === "NO_SCOPE" ? (
        <NoScope connectHref={connectHref} />
      ) : isNothingToDo ? (
        <NothingToDo allHref={links.filter("all")} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <Queue
            tab={tab}
            list={list}
            filter={filter}
            sort={sort}
            q={q}
            links={links}
            now={now}
          />
          {children ?? (
            <p className="p-6 text-muted-foreground">Wybierz sprawę z listy.</p>
          )}
        </div>
      )}
    </div>
  );
}
