import Link from "next/link";
import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { publicEnv } from "@/lib/public-env";
import DemoDraftCard from "@/modules/drafts/components/card/DemoDraftCard";
import ImportScreen from "@/modules/drafts/components/import/ImportScreen";
import DraftList from "@/modules/drafts/components/list/DraftList";
import {
  cardFixtures,
  importFixtures,
  listFixtures,
} from "@/modules/drafts/fixtures";
import { requirePageUser } from "@/server/auth/guards";

const SCREENS = [
  ...listFixtures.map(({ state }) => ({ screen: "Wystawianie", state })),
  ...importFixtures.map(({ state }) => ({ screen: "Import", state })),
  ...cardFixtures.map(({ screen, state }) => ({ screen, state })),
];

/**
 * Every state of the mockup of F1 on fixed data, for building the screens. Does not exist in production. Only this
 * server component imports the fixtures and hands one of them over in props.
 */
export default async function DraftFixturesPage({
  searchParams,
}: {
  searchParams: Promise<{ screen?: string; state?: string }>;
}) {
  await requirePageUser();
  if (publicEnv.nodeEnv === "production") notFound();

  const query = await searchParams;
  const current =
    SCREENS.find(
      ({ screen, state }) => screen === query.screen && state === query.state,
    ) ??
    SCREENS.find(({ screen }) => screen === query.screen) ??
    SCREENS[0];
  const { screen, state } = current ?? {};
  const list = listFixtures.find((fixture) => fixture.state === state);
  const photoImport = importFixtures.find((fixture) => fixture.state === state);
  const card = cardFixtures.find(
    (fixture) => fixture.screen === screen && fixture.state === state,
  );

  return (
    <>
      <SubpageHeading text="Stany wystawiania" />
      <nav aria-label="Stany" className="mb-6 flex flex-col gap-1 text-sm">
        {[...new Set(SCREENS.map((item) => item.screen))].map((name) => (
          <div key={name} className="flex flex-wrap gap-x-3">
            <b>{name}:</b>
            {SCREENS.filter((item) => item.screen === name).map((item) => (
              <Link
                key={item.state}
                href={{
                  query: { screen: item.screen, state: item.state },
                }}
                aria-current={item === current ? "page" : undefined}
                className="underline aria-[current=page]:font-bold"
              >
                {item.state}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      {screen === "Wystawianie" && list && (
        <DraftList data={list.data} isDemo />
      )}
      {screen === "Import" && photoImport && (
        <ImportScreen data={photoImport.data} />
      )}
      {card && (
        <>
          {card.ai && (
            <p className="mb-4 text-sm text-muted-foreground">
              Stan AI dołoży {card.ai}. Do tego czasu karta wygląda jak bez AI.
            </p>
          )}
          <DemoDraftCard
            key={`${card.screen} ${card.state}`}
            data={card.data}
            ai={null}
            initialStage={card.stage}
            only={card.only}
            models={listFixtures[0].data.drafts}
            colors={importFixtures[0].data.colors}
          />
        </>
      )}
    </>
  );
}
