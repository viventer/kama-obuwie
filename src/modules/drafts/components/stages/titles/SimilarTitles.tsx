"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import {
  markTitleWords,
  type SimilarTitle,
  type SimilarTitles as SimilarTitlesResult,
} from "@/modules/drafts/similarTitles";
import { isFieldDisabled, sizesOf, titleLimit } from "@/modules/drafts/stages";
import type { StageProps } from "../types";

type Loaded =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; result: SimilarTitlesResult };

/**
 * Titles of similar offered models to copy (F3 spec §3a), above the offer titles. Read when the stage opens, from the
 * saved draft. Not in a read only card nor in the correction after a publication, like the AI titles.
 */
export default function SimilarTitles(props: StageProps<"titles">) {
  if (props.disabled || props.only !== null) return null;
  return <SimilarTitlesCard {...props} />;
}

function SimilarTitlesCard(props: StageProps<"titles">) {
  const { draft, context, save, flush, openStage, actions } = props;
  const run = useRunAction();
  const { showToast } = useToast();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const limit = titleLimit(sizesOf(context.sizingTable));
  const targets = draft.colors.filter(
    ({ id }) => !isFieldDisabled(props, `title:${id}`),
  );

  async function load() {
    setLoaded({ status: "loading" });
    // The server reads the saved category and parameters.
    const result = (await flush())
      ? await run(actions.findSimilarTitles({ draftId: draft.id }))
      : null;
    setLoaded(
      result ? { status: "ready", result: result.data } : { status: "failed" },
    );
  }
  const loadOnOpen = useEffectEvent(() => void load());
  useEffect(() => {
    loadOnOpen();
  }, []);

  /** Puts the title into every color that can be changed. "Cofnij" leaves a title changed since then. */
  const insert = (title: string) => {
    const before = new Map(targets.map(({ id, title }) => [id, title]));
    void save((current) => ({
      ...current,
      colors: current.colors.map((color) =>
        before.has(color.id) ? { ...color, title } : color,
      ),
    }));
    showToast(
      "Tytuł wstawiony. Popraw słowa, które nie pasują.",
      "default",
      undefined,
      {
        label: "Cofnij",
        onClick: () =>
          void save((current) => ({
            ...current,
            colors: current.colors.map((color) =>
              color.title === title && before.has(color.id)
                ? { ...color, title: before.get(color.id) ?? "" }
                : color,
            ),
          })),
      },
    );
  };

  const rows = (
    result: Extract<SimilarTitlesResult, { categoryChosen: true }>,
  ) => [
    ...(result.modelTitle
      ? [{ similar: result.modelTitle, ofSameModel: true }]
      : []),
    ...result.similar
      .filter(({ title }) => title !== result.modelTitle?.title)
      .map((similar) => ({ similar, ofSameModel: false })),
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Tytuły podobnych modeli</h2>
        </CardTitle>
        <CardDescription>
          Wstaw tytuł i popraw słowa, które nie pasują. Podkreślone słowa nie
          wynikają z danych tego modelu.
        </CardDescription>
      </CardHeader>
      <CardContent aria-live="polite">
        {loaded.status === "loading" && (
          <p className="text-sm text-muted-foreground">
            Szukam podobnych tytułów…
          </p>
        )}
        {loaded.status === "failed" && (
          <div className="flex items-center gap-3 text-sm">
            <span>Nie udało się pobrać podobnych tytułów.</span>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Spróbuj ponownie
            </Button>
          </div>
        )}
        {loaded.status === "ready" &&
          (!loaded.result.categoryChosen ? (
            <div className="flex items-center gap-3 text-sm">
              <span>Wybierz najpierw kategorię w etapie Parametry.</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => openStage("parameters")}
              >
                Przejdź do Parametrów
              </Button>
            </div>
          ) : rows(loaded.result).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              W tej kategorii nie ma jeszcze wystawionych modeli z tytułem.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows(loaded.result).map(({ similar, ofSameModel }) => (
                <SimilarRow
                  key={similar.title}
                  similar={similar}
                  ofSameModel={ofSameModel}
                  draft={draft}
                  limit={limit}
                  insertLabel={
                    targets.length > 1 ? "Wstaw do wszystkich kolorów" : "Wstaw"
                  }
                  canInsert={targets.length > 0}
                  onInsert={() => insert(similar.title)}
                />
              ))}
            </ul>
          ))}
      </CardContent>
    </Card>
  );
}

function SimilarRow({
  similar,
  ofSameModel,
  draft,
  limit,
  insertLabel,
  canInsert,
  onInsert,
}: {
  similar: SimilarTitle;
  ofSameModel: boolean;
  draft: StageProps<"titles">["draft"];
  limit: number;
  insertLabel: string;
  canInsert: boolean;
  onInsert(): void;
}) {
  const words = markTitleWords(similar, draft, { ofSameModel });
  const length = similar.title.length;
  return (
    <li className="flex items-center gap-3 rounded-sm border px-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {ofSameModel && <Badge className="self-start">Ten model</Badge>}
        <span className="wrap-anywhere">
          {words.map(({ text, start, doubt }) =>
            doubt ? (
              <span
                key={start}
                title={doubt}
                className="underline decoration-destructive decoration-wavy underline-offset-4"
              >
                {text}
                <span className="sr-only"> ({doubt})</span>
              </span>
            ) : (
              text
            ),
          )}
        </span>
      </div>
      <span
        className={cn(
          "shrink-0 text-sm",
          length > limit ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {length}/{limit}
      </span>
      <Button
        type="button"
        variant="outline"
        className="shrink-0"
        disabled={!canInsert}
        onClick={onInsert}
      >
        {insertLabel}
      </Button>
    </li>
  );
}
