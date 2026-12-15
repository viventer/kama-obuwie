import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { publicEnv } from "@/lib/public-env";
import DemoFields from "@/modules/ai/components/DemoFields";
import FixtureBars from "@/modules/ai/components/FixtureBars";
import { proposalFixtures } from "@/modules/ai/fixtures";
import { getDemoField, getProposals } from "@/modules/ai/server/queries";
import { requirePageUser } from "@/server/auth/guards";

/**
 * The test task and every state of the AI bar. Does not exist in production. Only this server component imports the
 * fixtures and hands them over in props, so they stay out of the bundle of the browser.
 */
export default async function AiDemoPage() {
  const actor = await requirePageUser();
  if (publicEnv.nodeEnv === "production") notFound();

  const field = await getDemoField(actor);
  const {
    proposals: [proposal],
    limits,
  } = await getProposals(actor, [field.subjectKey]);
  if (!proposal) throw new Error("getProposals returned no view of the field");

  const [none] = proposalFixtures;
  return (
    <div className="flex flex-col gap-6">
      <SubpageHeading text="Propozycje AI" />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Zadanie testowe</h2>
        <p className="text-sm text-muted-foreground">
          Prawdziwe wywołanie modelu. Zaproponuj tekst, popraw go, wygeneruj
          ponownie i zaakceptuj. W trakcie generowania pisz w polu obok.
        </p>
        <DemoFields field={field} initial={{ proposal, limits }} />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Stany paska</h2>
        <p className="text-sm text-muted-foreground">
          Podgląd z danych stałych: strzałki działają, pozostałe przyciski nic
          nie robią.
        </p>
        <FixtureBars
          fixtures={[
            ...proposalFixtures,
            { ...none, name: "Koszt przy akcji", costUsd: 0.08 },
          ]}
        />
      </section>
    </div>
  );
}
