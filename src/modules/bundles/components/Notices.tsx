"use client";

import { ExternalLink, Info, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { BrokenBundle, CheckSummary } from "../schemas";
import { capitalize, categoryLabel, offersLabel, pluralForm } from "./format";

export const SEASONS_PAGE = "/admin-panel/categories/seasons";

export function SeasonChangedNotice() {
  return (
    <Alert role="status">
      <Info aria-hidden />
      <span>
        Propozycje są przygotowane dla innego sezonu. Przygotuj je ponownie,
        żeby zmienić dobór.
      </span>
    </Alert>
  );
}

export function MissingSeasonsNotice({
  categories,
}: {
  categories: CheckSummary["categoriesWithoutSeason"];
}) {
  if (categories.length === 0) return null;
  const count = categories.length;
  return (
    <Alert>
      <TriangleAlert aria-hidden />
      <span className="grow">
        {count}{" "}
        {pluralForm(count, [
          "kategoria nie ma ustawionego sezonu, więc nie trafi",
          "kategorie nie mają ustawionego sezonu, więc nie trafią",
          "kategorii nie ma ustawionego sezonu, więc nie trafi",
        ])}{" "}
        do zestawów:{" "}
        {categories
          .map((category) => categoryLabel(category).toLocaleLowerCase("pl"))
          .join(", ")}
        . Zmiana sezonów zadziała po ponownym przygotowaniu propozycji.
      </span>
      <Button asChild size="sm" variant="outline">
        <Link href={SEASONS_PAGE}>Ustaw sezony</Link>
      </Button>
    </Alert>
  );
}

const soldOutText = ({ soldOut }: BrokenBundle): string =>
  soldOut
    .map(({ category, products }) =>
      category
        ? `${capitalize(category)} (${products.join(", ")})`
        : products.join(", "),
    )
    .join(", ");

export function BrokenBundlesNotice({ bundles }: { bundles: BrokenBundle[] }) {
  const [open, setOpen] = useState(true);
  if (bundles.length === 0) return null;
  // A bundle of two models has two rows.
  const count = new Set(bundles.map((bundle) => bundle.bundleId)).size;
  return (
    <div className="rounded-xs border">
      <Alert className="border-0">
        <TriangleAlert aria-hidden />
        <span className="grow">
          <span className="font-medium">
            {count}{" "}
            {pluralForm(count, [
              "Wasz zestaw nie działa",
              "Wasze zestawy nie działają",
              "Waszych zestawów nie działa",
            ])}
            , bo dobrane buty się wyprzedały.
          </span>
          <br />
          <span className="text-muted-foreground">
            Zestaw wróci sam, gdy buty znów będą na stanie. Jeśli ich nie
            będzie, usuń zestaw w Allegro, a przy następnym sprawdzeniu model
            dostanie nową propozycję.
          </span>
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={open}
          aria-controls="broken-bundles"
          aria-label={`${open ? "Ukryj" : "Pokaż"} niedziałające zestawy`}
          onClick={() => setOpen(!open)}
        >
          {open ? "Ukryj" : "Pokaż"}
        </Button>
      </Alert>
      <ul id="broken-bundles" hidden={!open} className="m-0 list-none p-0">
        {bundles.map((bundle) => (
          <li
            key={`${bundle.bundleId}-${bundle.modelName}`}
            className="grid grid-cols-[16rem_minmax(0,1fr)_auto] items-center gap-4 border-t px-4 py-2 text-sm"
          >
            <div>
              <p className="font-medium">{bundle.modelName}</p>
              <p className="text-xs text-muted-foreground">
                {bundle.category && `${categoryLabel(bundle.category)}, `}
                {offersLabel(bundle.offerCount)}
              </p>
            </div>
            <span>Wyprzedane: {soldOutText(bundle)}</span>
            <Button asChild size="sm" variant="outline">
              <a
                href={bundle.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Otwórz w Allegro: ${bundle.modelName} (nowa karta)`}
              >
                Otwórz w Allegro <ExternalLink aria-hidden />
              </a>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
