"use client";

import { LoaderCircle } from "lucide-react";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { SPIN } from "@/modules/background-actions/components/list/status";
import { saveCategorySeasonsAction } from "@/modules/catalog/actions";
import {
  SEASONS,
  type Season,
  type ShoeRootCategory,
} from "@/modules/catalog/schemas";
import { capitalize, seasonLabel } from "./format";

type Category = { id: string; name: string; seasons: Season[] };

const same = (a: Season[], b: Season[]) =>
  a.length === b.length && a.every((season) => b.includes(season));

/** The table of categories of shoes and the four seasons. "Zapisz" sends only the categories that were changed. */
export default function SeasonsTable({
  groups,
}: {
  groups: Array<{ rootCategory: ShoeRootCategory; categories: Category[] }>;
}) {
  const run = useRunAction();
  const { showToast } = useToast();
  const [drafts, setDrafts] = useState<Record<string, Season[]>>({});
  const [saving, setSaving] = useState(false);

  const changes = Object.fromEntries(
    groups
      .flatMap((group) => group.categories)
      .flatMap(({ id, seasons }) =>
        drafts[id] && !same(drafts[id], seasons) ? [[id, drafts[id]]] : [],
      ),
  );
  const changed = Object.keys(changes).length > 0;

  const save = async () => {
    if (!changed || saving) return;
    setSaving(true);
    const sent = changes;
    const result = await run(saveCategorySeasonsAction(sent));
    setSaving(false);
    if (!result) return;
    // The page brings the saved values. What was changed again meanwhile stays.
    setDrafts((now) =>
      Object.fromEntries(
        Object.entries(now).filter(
          ([id, seasons]) => !sent[id] || !same(seasons, sent[id]),
        ),
      ),
    );
    showToast("Zapisano sezony kategorii", "success");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-medium">Sezony kategorii</h1>
          <p className="text-sm text-muted-foreground">
            Kategoria trafia do zestawów tylko w zaznaczonych sezonach.
          </p>
        </div>
        <Button
          type="button"
          variant="important"
          className="aria-disabled:cursor-default aria-disabled:opacity-50"
          aria-disabled={!changed || saving}
          aria-busy={saving}
          onClick={save}
        >
          {saving && <LoaderCircle aria-hidden className={SPIN} />}
          Zapisz
        </Button>
      </div>
      {groups.length === 0 ? (
        <p className="py-8 text-sm text-muted-foreground">
          Nie ma kategorii obuwia.
        </p>
      ) : (
        <Table containerClassName="border" aria-label="Sezony kategorii">
          <TableHeader>
            <TableRow>
              <TableHead>Kategoria</TableHead>
              {SEASONS.map((season) => (
                <TableHead key={season} className="w-24">
                  {seasonLabel(season)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => (
              <Fragment key={group.rootCategory}>
                <TableRow className="bg-card">
                  <TableHead scope="colgroup" colSpan={SEASONS.length + 1}>
                    {capitalize(group.rootCategory)}
                  </TableHead>
                </TableRow>
                {group.categories.map((category) => {
                  const chosen = drafts[category.id] ?? category.seasons;
                  return (
                    <TableRow key={category.id}>
                      <TableHead scope="row" className="font-normal">
                        {category.name}
                        {chosen.length === 0 && (
                          <span className="text-muted-foreground">
                            {" "}
                            brak sezonu, nie trafia do zestawów
                          </span>
                        )}
                      </TableHead>
                      {SEASONS.map((season) => (
                        <TableCell key={season}>
                          <Checkbox
                            checked={chosen.includes(season)}
                            aria-label={`${category.name} ${group.rootCategory.split(" ")[1]}, ${season}`}
                            onCheckedChange={(value) =>
                              setDrafts((now) => {
                                const before =
                                  now[category.id] ?? category.seasons;
                                return {
                                  ...now,
                                  [category.id]: SEASONS.filter((item) =>
                                    item === season
                                      ? value === true
                                      : before.includes(item),
                                  ),
                                };
                              })
                            }
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
