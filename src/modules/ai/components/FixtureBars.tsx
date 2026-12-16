"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import AiProposalBar from "@/modules/ai/components/AiProposalBar";
import { snapshotOf } from "@/modules/ai/hooks/proposalState";
import type { AiProposalControls } from "@/modules/ai/hooks/useAiProposal";
import { DemoOutputSchema } from "@/modules/ai/schemas";
import type { AiLimits, AiProposalView } from "@/server/ai/types";

export type BarFixture = {
  name: string;
  proposal: AiProposalView;
  limits: AiLimits;
  /** The cost shown next to the action ("ok. 0,08 USD"). */
  costUsd?: number;
};

const nothing = () => {};

/**
 * Every state of the bar (spec §4) drawn from fixed data, with the arrows working and the other buttons doing nothing.
 * The states come in props from the server page, so `fixtures.ts` stays out of the bundle of the browser.
 */
export default function FixtureBars({ fixtures }: { fixtures: BarFixture[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {fixtures.map((fixture) => (
        <FixtureBar key={fixture.name} fixture={fixture} />
      ))}
    </div>
  );
}

function FixtureBar({ fixture }: { fixture: BarFixture }) {
  const [userSelected, setUserSelected] = useState<number | null>(null);
  const proposal: AiProposalControls = {
    ...snapshotOf({
      proposal: fixture.proposal,
      limits: fixture.limits,
      userSelected,
      generation: null,
      refusal: null,
    }),
    pending: false,
    select: setUserSelected,
    generate: nothing,
    fix: nothing,
    regenerate: nothing,
    refresh: nothing,
  };
  return (
    <Card className="border">
      <CardHeader>
        <CardTitle>{fixture.name}</CardTitle>
      </CardHeader>
      <CardContent>
        <AiProposalBar
          proposal={proposal}
          label="Zaproponuj tekst"
          costUsd={fixture.costUsd}
        >
          {(version) => {
            const output = DemoOutputSchema.safeParse(version.output);
            return proposal.state === "ACCEPTED" || !output.success ? null : (
              <p className="rounded-md border p-3 text-sm">
                {output.data.text}
              </p>
            );
          }}
        </AiProposalBar>
      </CardContent>
    </Card>
  );
}
