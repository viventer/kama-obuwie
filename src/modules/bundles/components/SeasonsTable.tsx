"use client";

import { LoaderCircle } from "lucide-react";
import { Fragment, useState } from "react";
import { Button } from "@/components/admin/ui/button";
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

const field = (id: string, season: Season) => `${id}:${season}`;

/** The table of categories of shoes and the four seasons. "Zapisz" sends only the categories that were changed. */
export default function SeasonsTable({
  groups,
}: {
  groups: Array<{ rootCategory: ShoeRootCategory; categories: Category[] }>;
}) {
  const run = useRunAction();
  const { showToast } = useToast();
  /** Changed fields only, one category and season each. The rest is always the newest data of the page. */
  const [edits, setEdits] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const chosenOf = ({ id, seasons }: Category): Season[] =>
    SEASONS.filter(
      (season) => edits[field(id, season)] ?? seasons.includes(season),
    );
  // Somebody else may have saved the same meanwhile: that field is not a change any more.
  const changes = Object.fromEntries(
    groups
      .flatMap((group) => group.categories)
      .flatMap((category) => {
        const chosen = chosenOf(category);
        const same = SEASONS.every(
          (season) =>
            chosen.includes(season) === category.seasons.includes(season),
        );
        return same ? [] : [[category.id, chosen]];
      }),
  );
  const changed = Object.keys(changes).length > 0;

  const toggle = (category: Category, season: Season, value: boolean) =>
    setEdits((now) => {
      const next = { ...now };
      if (value === category.seasons.includes(season))
        delete next[field(category.id, season)];
      else next[field(category.id, season)] = value;
      return next;
    });

  const save = async () => {
    if (!changed || saving) return;
    setSaving(true);
    const sent = edits;
    const result = await run(saveCategorySeasonsAction(changes));
    setSaving(false);
    if (!result) return;
    // The page brings the saved values. What was changed again meanwhile stays.
    setEdits((now) =>
      Object.fromEntries(
        Object.entries(now).filter(([key, value]) => sent[key] !== value),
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
                  const chosen = chosenOf(category);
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
                              toggle(category, season, value === true)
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
