import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pointsLabel } from "./format";
import type { ColourModel, RowOffer } from "./model";

const cell = "px-3 py-1 text-right tabular-nums";

/** The points of every size of a colour per criterion. Sizes shown in the row are marked. */
export default function ScoreBreakdown({
  id,
  model,
  shown,
  proposed,
  onCollapse,
}: {
  id: string;
  model: ColourModel;
  shown: RowOffer[];
  proposed: boolean;
  onCollapse: () => void;
}) {
  const { colour, scored } = model;
  const criteria = scored[0].score.criteria;
  const isShown = (offerId: string) =>
    shown.some((s) => s.offer.offerId === offerId);
  const marked = (offerId: string) =>
    isShown(offerId) && "bg-brand/30 font-bold";
  const problems = scored.flatMap(({ offer, score }) => {
    const texts = [
      ...(score.unmet.length > 0
        ? [`Nie spełnia warunków: ${score.unmet.join("; ")}`]
        : []),
      ...(score.waiting && !(score.waiting.reason === "overdue" && proposed)
        ? [score.waiting.text]
        : []),
    ];
    return texts.map((text) => ({ size: offer.size, text }));
  });

  return (
    <tr id={id}>
      <td colSpan={5} className="border-b py-1 pr-4 pb-5 pl-[34px]">
        <div className="rounded-xs bg-card px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-medium">
              Punkty za kryteria: {colour.model}, {colour.colour}
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCollapse}
            >
              Zwiń
            </Button>
          </div>
          {problems.length > 0 ? (
            problems.map(({ size, text }) => (
              <p
                key={`${size}-${text}`}
                className="mt-1 flex gap-1.5 text-[0.8125rem] leading-[1.125rem]"
              >
                <TriangleAlert
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-accent"
                />
                <span>
                  Rozmiar {size}. {text}
                </span>
              </p>
            ))
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Wszystkie rozmiary spełniają warunki.
            </p>
          )}
          <table className="mt-3 w-auto min-w-[70%] text-sm">
            <thead>
              <tr className="border-b">
                <th className="px-3 py-1 text-left font-medium">Kryterium</th>
                {scored.map(({ offer }) => (
                  <th
                    key={offer.offerId}
                    className={cn(cell, "font-medium", marked(offer.offerId))}
                  >
                    {offer.size}
                  </th>
                ))}
                <th className={cn(cell, "font-medium text-muted-foreground")}>
                  Najwięcej
                </th>
              </tr>
            </thead>
            <tbody>
              {criteria.map((criterion, index) => (
                <tr key={criterion.name} className="border-b last:border-b-0">
                  <td className="px-3 py-1 text-left">{criterion.name}</td>
                  {scored.map(({ offer, score }) => (
                    <td
                      key={offer.offerId}
                      className={cn(cell, marked(offer.offerId))}
                    >
                      {pointsLabel(score.criteria[index].points)}
                    </td>
                  ))}
                  <td className={cn(cell, "text-muted-foreground")}>
                    {pointsLabel(criterion.max)}
                  </td>
                </tr>
              ))}
              <tr className="border-t font-bold">
                <td className="px-3 py-1 text-left">Ocena</td>
                {scored.map(({ offer, score }) => (
                  <td
                    key={offer.offerId}
                    className={cn(cell, marked(offer.offerId))}
                  >
                    {score.score}
                  </td>
                ))}
                <td className={cn(cell, "text-muted-foreground")}>100</td>
              </tr>
            </tbody>
          </table>
          {model.isNew && (
            <p className="mt-3 text-xs text-muted-foreground">
              Nowy kolor nie ma punktów za wcześniejsze wyróżnienie. Pozostałe
              są przeliczone do 100.
            </p>
          )}
        </div>
      </td>
    </tr>
  );
}
