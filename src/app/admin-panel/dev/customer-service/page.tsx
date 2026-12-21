import Link from "next/link";
import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { publicEnv } from "@/lib/public-env";
import CustomerServicePage from "@/modules/customer-service/components/page/CustomerServicePage";
import DemoEnvironment from "@/modules/customer-service/components/page/DemoEnvironment";
import {
  QueueSkeleton,
  ThreadSkeleton,
} from "@/modules/customer-service/components/page/EmptyStates";
import { pageHref } from "@/modules/customer-service/components/page/href";
import { pageLinks } from "@/modules/customer-service/components/page/links";
import PageHeader from "@/modules/customer-service/components/page/PageHeader";
import ThreadContext from "@/modules/customer-service/components/page/ThreadContext";
import ThreadWorkspace from "@/modules/customer-service/components/page/ThreadWorkspace";
import {
  FIXTURES_NOW,
  type PageScene,
  pageScenes,
} from "@/modules/customer-service/fixtures";
import { requirePageUser } from "@/server/auth/guards";

const SCENES = pageScenes as Record<string, PageScene>;
const NAMES = Object.keys(SCENES);
const ALLEGRO = "https://allegro.pl.allegrosandbox.pl";

/**
 * Every state of mockup D on fixed data, for building and checking the screen. Does not exist in production. Only this
 * server component imports the fixtures and hands one scene over in props. Nothing is sent from here: the actions are
 * stand-ins, and "Następna" stays in the preview.
 */
export default async function CustomerServiceFixturesPage({
  searchParams,
}: {
  searchParams: Promise<{ scene?: string; thread?: string }>;
}) {
  await requirePageUser();
  if (publicEnv.nodeEnv === "production") notFound();

  const query = await searchParams;
  // "Następna" leads to the scene of that thread, so the way on can be followed.
  const byThread = query.thread
    ? NAMES.find((name) => SCENES[name].thread?.row.id === query.thread)
    : undefined;
  const name =
    byThread ?? (query.scene && query.scene in SCENES ? query.scene : NAMES[0]);
  const scene = SCENES[name];
  const previewPath = `/admin-panel/dev/customer-service?scene=${name}`;
  const links = pageLinks(ALLEGRO);
  const { list, thread, ui } = scene;
  const sceneHref = (next: string) =>
    `/admin-panel/dev/customer-service?scene=${next}`;

  return (
    <>
      <SubpageHeading text="Stany obsługi klienta" />
      <nav
        aria-label="Stany"
        className="mb-6 flex flex-wrap gap-x-3 gap-y-1 text-sm"
      >
        {NAMES.map((item) => (
          <Link
            key={item}
            href={sceneHref(item)}
            aria-current={item === name ? "page" : undefined}
            className={
              item === name ? "font-medium underline" : "text-muted-foreground"
            }
          >
            {item}
          </Link>
        ))}
      </nav>
      <DemoEnvironment now={FIXTURES_NOW} previewPath={previewPath}>
        {ui.isLoading ? (
          <div>
            <PageHeader
              tab={scene.tab}
              list={list}
              tabHref={(tab) => pageHref(tab)}
            />
            <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
              <QueueSkeleton />
              <ThreadSkeleton />
            </div>
          </div>
        ) : (
          <CustomerServicePage
            tab={scene.tab}
            filter={scene.filter}
            sort={scene.sort}
            q=""
            list={list}
            now={FIXTURES_NOW}
            tabHref={() => previewPath}
            connectHref="#"
            links={{
              thread: (id) => `${previewPath}&thread=${id}`,
              filter: () => previewPath,
              sort: { filed: previewPath, due: previewPath },
              search: {
                action: "/admin-panel/dev/customer-service",
                hidden: { scene: name },
              },
            }}
          >
            {thread ? (
              <ThreadWorkspace
                key={thread.row.id + name}
                list={list}
                thread={thread}
                proposal={scene.proposal}
                limits={scene.limits}
                versions={scene.versions}
                ui={ui}
                links={links}
                context={
                  <ThreadContext
                    thread={thread}
                    allegroBase={links.allegroBase}
                  />
                }
              />
            ) : null}
          </CustomerServicePage>
        )}
      </DemoEnvironment>
    </>
  );
}
