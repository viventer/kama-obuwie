import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getProposals } from "@/modules/ai/server/queries";
import CustomerServicePage from "@/modules/customer-service/components/page/CustomerServicePage";
import { ThreadSkeleton } from "@/modules/customer-service/components/page/EmptyStates";
import { LiveEnvironment } from "@/modules/customer-service/components/page/environment";
import { pageHref } from "@/modules/customer-service/components/page/href";
import { pageLinks } from "@/modules/customer-service/components/page/links";
import ThreadContext from "@/modules/customer-service/components/page/ThreadContext";
import ThreadWorkspace from "@/modules/customer-service/components/page/ThreadWorkspace";
import type { PageLinks } from "@/modules/customer-service/components/page/ui";
import {
  PageQuerySchema,
  TAB_PATHS,
  TabPathSchema,
} from "@/modules/customer-service/schemas";
import {
  getReplyVersions,
  getThread,
  getThreadList,
} from "@/modules/customer-service/server/queries";
import type { ThreadListView } from "@/modules/customer-service/types";
import { requirePageUser } from "@/server/auth/guards";
import type { Actor } from "@/server/auth/permissions";
import { getAllegroEnv } from "@/server/env";

type Props = {
  params: Promise<{ tab: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata() {
  return { title: "Obsługa klienta" };
}

/** The thread is read from Allegro, so the queue is drawn first and this part follows. */
async function ThreadSection({
  actor,
  threadId,
  list,
  links,
}: {
  actor: Actor;
  threadId: string;
  list: ThreadListView;
  links: PageLinks;
}) {
  const thread = await getThread(actor, threadId);
  const { proposals, limits } = await getProposals(
    actor,
    thread.replySubjectKey ? [thread.replySubjectKey] : [],
  );
  const proposal =
    proposals.find(({ subjectKey }) => subjectKey === thread.replySubjectKey) ??
    null;
  const versions = proposal
    ? await getReplyVersions(actor, threadId, proposal.versions)
    : [];
  return (
    <ThreadWorkspace
      list={list}
      thread={thread}
      proposal={proposal}
      limits={limits}
      versions={versions}
      ui={{}}
      links={links}
      context={
        <ThreadContext thread={thread} allegroBase={links.allegroBase} />
      }
    />
  );
}

/** "Obsługa klienta" (F10): `messages`, `disputes` or `claims`, with `PageQuerySchema` in the address. */
export default async function CustomerServiceRoute(props: Props) {
  const actor = await requirePageUser();
  const { tab: path } = await props.params;
  const parsedPath = TabPathSchema.safeParse(path);
  if (!parsedPath.success) notFound();
  const tab = TAB_PATHS[parsedPath.data];

  const raw = await props.searchParams;
  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const query = PageQuerySchema.parse({
    thread: first(raw.thread),
    filter: first(raw.filter),
    q: first(raw.q),
    sort: first(raw.sort),
  });

  const list = await getThreadList(actor, tab, query);
  // The open thread stays in the address, so a list that shifts under it does not change what is open.
  if (list.selectedId && query.thread !== list.selectedId)
    redirect(pageHref(tab, { ...query, thread: list.selectedId }));

  const links = pageLinks(getAllegroEnv().NEXT_PUBLIC_ALLEGRO_BASE_URL);
  const now = new Date().toISOString();
  const keep = { ...query, thread: list.selectedId ?? undefined };
  return (
    <LiveEnvironment now={now}>
      <CustomerServicePage
        tab={tab}
        filter={query.filter}
        sort={query.sort}
        q={query.q}
        list={list}
        now={now}
        tabHref={(other) => pageHref(other)}
        connectHref={links.connectAllegro}
        links={{
          thread: (id) => pageHref(tab, { ...query, thread: id }),
          filter: (filter) => pageHref(tab, { filter }),
          sort: {
            filed: pageHref(tab, { ...keep, sort: "filed" }),
            due: pageHref(tab, { ...keep, sort: "due" }),
          },
          search: {
            action: pageHref(tab),
            hidden: {},
          },
        }}
      >
        {list.selectedId ? (
          <Suspense key={list.selectedId} fallback={<ThreadSkeleton />}>
            <ThreadSection
              actor={actor}
              threadId={list.selectedId}
              list={list}
              links={links}
            />
          </Suspense>
        ) : null}
      </CustomerServicePage>
    </LiveEnvironment>
  );
}
