import type { StageProblem } from "@/modules/drafts/stages";

/** Stands in for the fields of a stage that is not built yet. The last stage removes it. */
export default function StagePending({
  problems,
}: {
  problems: StageProblem[];
}) {
  const fields = [...new Set(problems.map(({ field }) => field))];
  return (
    <div className="flex flex-col gap-2 text-sm text-muted-foreground">
      <p>Pola tego etapu jeszcze powstają.</p>
      {fields.map((field) => (
        <div key={field} data-field={field} tabIndex={-1} className="w-fit">
          {field}
        </div>
      ))}
    </div>
  );
}
