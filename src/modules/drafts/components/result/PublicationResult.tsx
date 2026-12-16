"use client";

import { LoaderCircle, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ACTIONS_PAGE } from "@/modules/background-actions/components/indicator/logic";
import ActionBlock from "@/modules/background-actions/components/list/ActionBlock";
import { StaleBanner } from "@/modules/background-actions/components/list/PageStates";
import {
  useActionsPageOpen,
  useBackgroundActions,
} from "@/modules/background-actions/hooks/useBackgroundActions";
import type { RunOperation } from "@/modules/drafts/hooks/useDraftCard";
import {
  PUBLICATION_REFUSALS,
  publicationState,
} from "@/modules/drafts/publicationState";
import type { ProductDraftWithId } from "@/modules/drafts/schemas";
import { type StageContext, sizesOf } from "@/modules/drafts/stages";
import type {
  DraftCardActions,
  DraftListItem,
  DraftPublicationView,
} from "@/modules/drafts/types";
import { colorName, sizesWithoutOffer } from "../stages/publish/offerPlan";
import NextModel from "./NextModel";
import PublishedModel from "./PublishedModel";
import ResultHeading from "./ResultHeading";
import { rememberAction, usePublish } from "./usePublish";

/** The draft goes in the same job that ends the action. Later than this, closing it has failed. */
const CLOSING_MS = 60_000;

/** "Wynik": the action of F9 in the card, or "Wznów publikację" when F9 does not keep it any more. */
export default function PublicationResult({
  draft,
  publication,
  sizingTable,
  isLocked,
  models,
  run,
  publishDraft,
}: {
  draft: ProductDraftWithId;
  publication: DraftPublicationView;
  sizingTable: StageContext["sizingTable"];
  /** Somebody else edits the model, or this window is out of date. */
  isLocked: boolean;
  models: DraftListItem[] | undefined;
  run: RunOperation;
  publishDraft: DraftCardActions["publishDraft"];
}) {
  const router = useRouter();
  const { data, error, refresh } = useBackgroundActions();
  const actionId = publication.action?.id;
  useActionsPageOpen({ shows: ({ id }) => id === actionId });
  const [expanded, setExpanded] = useState(false);

  // The poll is newer than the page, but it does not have an action that has just started.
  const live = data?.actions.find(({ id }) => id === actionId);
  const action = live ?? publication.action;
  const polled = actionId ? data?.items?.[actionId] : undefined;
  const items =
    polled && action && polled.length >= action.total
      ? polled
      : publication.items;

  // The offers that exist, and so what can be changed, are read with the page.
  const isOlder = Boolean(
    live && publication.action && live.state !== publication.action.state,
  );
  useEffect(() => {
    if (isOlder) router.refresh();
  }, [isOlder, live?.state, router]);
  useEffect(() => {
    if (!actionId) return;
    // Next starts to follow `replaceState` in an effect that runs after this one, and forgets an earlier change of the
    // address at the next refresh.
    const timer = setTimeout(() => rememberAction(actionId));
    return () => clearTimeout(timer);
  }, [actionId]);

  const isDone = action?.state === "succeeded";
  const finishedAt = action?.finishedAt ?? 0;
  const [isLate, setIsLate] = useState(false);
  useEffect(() => {
    setIsLate(false);
    if (!isDone) return;
    const left = Math.max(0, finishedAt + CLOSING_MS - Date.now());
    const timer = setTimeout(() => {
      setIsLate(true);
      router.refresh();
    }, left);
    return () => clearTimeout(timer);
  }, [isDone, finishedAt, router]);

  const next = <NextModel models={models} currentId={draft.id} />;
  const resume = (count: number) => (
    <ResumeButton
      count={count}
      draftId={draft.id}
      disabled={isLocked}
      run={run}
      publishDraft={publishDraft}
    />
  );
  const zeros = sizesWithoutOffer(draft, sizesOf(sizingTable));
  const footnote = zeros && (
    <p className="text-sm text-muted-foreground">
      Bez oferty, stan 0: {zeros}.
    </p>
  );

  if (action?.state === "succeeded") {
    if (!isLate)
      return (
        <PublishedModel action={action} items={items}>
          {next}
        </PublishedModel>
      );
    return (
      <ResultHeading
        title="Publikacja jest niepełna"
        text="Oferty działają, ale wersja robocza się nie zamknęła. Wznowienie doda tylko to, czego brakuje, gotowych ofert nie powtórzy."
      >
        {resume(publication.missingOffers.length)}
        {next}
      </ResultHeading>
    );
  }

  if (!action || action.state === "resolved") {
    const { missingOffers, publishedOffers } = publication;
    const isUncertain = publicationState(publication) === "uncertain";
    const missing = draft.colors.flatMap((color) => {
      const sizes = missingOffers
        .filter(({ colorId }) => colorId === color.id)
        .map(({ size }) => size);
      return sizes.length > 0 ? [{ color, sizes }] : [];
    });
    const left = missingOffers.length;
    return (
      <>
        <ResultHeading
          title="Publikacja jest niepełna"
          text={
            isUncertain
              ? PUBLICATION_REFUSALS.uncertain
              : left > 0
                ? `Brakuje: ${left} z ${left + publishedOffers}. Wznowienie utworzy tylko brakujące, gotowych nie powtórzy.`
                : "Wszystkie oferty już działają. Wznowienie doda to, czego jeszcze brakuje, np. w Merchant Center, i zamknie wersję roboczą."
          }
        >
          {isUncertain ? (
            <Button asChild variant="important">
              <Link href={ACTIONS_PAGE}>Otwórz Akcje w tle</Link>
            </Button>
          ) : (
            resume(left)
          )}
          {next}
        </ResultHeading>
        {missing.length > 0 && (
          <ul className="flex flex-col gap-1 rounded-xs border bg-card p-4 text-sm">
            {missing.map(({ color, sizes }) => (
              <li key={color.id}>
                {colorName(color)}: {sizes.length > 1 ? "rozmiary" : "rozmiar"}{" "}
                {sizes.join(", ")}
              </li>
            ))}
          </ul>
        )}
        {footnote}
      </>
    );
  }

  const hasOffers = publication.publishedOffers > 0;
  const text = {
    running: "Trwa w tle. Możesz zamknąć kartę i pracować dalej.",
    stopped: hasOffers
      ? "Model jest w sklepie ze wszystkimi kolorami, a udane oferty już działają. Reszta czeka na uruchomienie."
      : "Publikacja zatrzymana, zanim powstała pierwsza oferta.",
    failed: hasOffers
      ? "Model jest w sklepie ze wszystkimi kolorami, a udane oferty już działają. Zostały poniższe sprawy."
      : publicationState(publication) === "uncertain"
        ? PUBLICATION_REFUSALS.uncertain
        : "Nic nie powstało. Możesz zmienić w karcie wszystko, nie tylko błędne pole.",
  }[action.state];

  return (
    <>
      <ResultHeading title="Publikacja" text={text}>
        {next}
      </ResultHeading>
      {error && <StaleBanner onRetry={() => refresh({ now: true })} />}
      <ul className="m-0 list-none p-0">
        <ActionBlock
          action={action}
          items={items}
          viewerId={data?.viewerId ?? ""}
          itemNoun={data?.nouns[action.type]}
          title="Allegro i Merchant Center"
          headingLevel="h3"
          expanded={expanded}
          onExpandedChange={setExpanded}
          onChanged={refresh}
        />
      </ul>
      {footnote}
    </>
  );
}

function ResumeButton({
  count,
  disabled,
  ...props
}: Parameters<typeof usePublish>[0] & { count: number; disabled: boolean }) {
  const { publish, isPublishing } = usePublish(props);
  return (
    <Button
      variant="important"
      disabled={disabled}
      aria-disabled={isPublishing}
      onClick={publish}
    >
      {isPublishing ? (
        <LoaderCircle aria-hidden className="animate-spin" />
      ) : (
        <Play aria-hidden />
      )}
      Wznów publikację{count > 0 && ` (${count})`}
    </Button>
  );
}
