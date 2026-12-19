import Link from "next/link";
import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { publicEnv } from "@/lib/public-env";
import AiRulesScreen from "@/modules/ai/components/rules/AiRulesScreen";
import type { RulesHistoryMode } from "@/modules/ai/components/rules/rulesHref";
import { aiRulesFixtures } from "@/modules/ai/fixtures";
import type { AiRulesHistoryView } from "@/modules/ai/schemas";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function historyModeOf(
  history: AiRulesHistoryView | undefined,
): RulesHistoryMode {
  if (!history) return "closed";
  return history.compare ? "compare" : "list";
}

/**
 * Every state of "Zasady AI". Does not exist in production. Only this server
 * component imports the fixtures and hands one of them over in props, so they
 * stay out of the bundle of the browser.
 */
export default async function AiRulesDevPage(props: Props) {
  await requirePageUser();
  if (publicEnv.nodeEnv === "production") notFound();

  const params = await props.searchParams;
  const current =
    aiRulesFixtures.find((item) => item.name === first(params.state)) ??
    aiRulesFixtures[0];
  if (!current) notFound();

  return (
    <div className="flex flex-col gap-6">
      <SubpageHeading text="Stany zasad AI" />
      <nav
        aria-label="Stany"
        className="flex flex-wrap gap-x-3 gap-y-1 text-sm"
      >
        {aiRulesFixtures.map((item) => (
          <Link
            key={item.name}
            href={{ query: { state: item.name } }}
            aria-current={item === current ? "page" : undefined}
            className="underline aria-[current=page]:font-bold"
          >
            {item.name}
          </Link>
        ))}
      </nav>
      <AiRulesScreen
        key={current.name}
        view={current.view}
        history={current.history ?? null}
        historyError={null}
        historyMode={historyModeOf(current.history)}
        preview={{
          values: current.values,
          note: current.note,
          saving: current.saving,
          error: current.error,
          toast: current.toast,
          restoreVersion: current.restoreVersion,
        }}
      />
    </div>
  );
}
