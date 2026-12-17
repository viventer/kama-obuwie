import { type DiffRow, diffLines, gapLabel } from "./lineDiff";

const ROW = {
  del: "bg-[color-mix(in_oklab,var(--destructive)_18%,transparent)]",
  add: "bg-[color-mix(in_oklab,var(--success)_18%,transparent)]",
  ctx: "text-muted-foreground",
} as const;

const SIGN = { del: "−", add: "+", ctx: " " } as const;

function DiffLine({ row }: { row: DiffRow }) {
  if (row.kind === "gap") {
    return (
      <div className="px-2 py-px text-muted-foreground italic">
        {gapLabel(row.count)}
      </div>
    );
  }
  return (
    <div
      className={`grid grid-cols-[1.5rem_minmax(0,1fr)] px-2 py-px whitespace-pre-wrap ${ROW[row.kind]}`}
    >
      <span
        className={
          row.kind === "ctx"
            ? "select-none text-muted-foreground"
            : `select-none font-bold ${row.kind === "del" ? "text-destructive" : "text-success"}`
        }
      >
        {SIGN[row.kind]}
      </span>
      <span>{row.text === "" ? " " : row.text}</span>
    </div>
  );
}

/** Removed lines of `before`, added lines of `after`. Equal texts say "bez zmian". */
export function LineDiff({
  before,
  after,
}: {
  before: string;
  after: string;
}) {
  const diff = diffLines(before, after);
  if (diff === "same") {
    return <p className="text-sm text-muted-foreground">bez zmian</p>;
  }
  return (
    <div className="overflow-hidden rounded-xs border font-mono text-xs leading-tight">
      {diff.map((row, index) => (
        <DiffLine key={`${row.kind}-${index}`} row={row} />
      ))}
    </div>
  );
}
