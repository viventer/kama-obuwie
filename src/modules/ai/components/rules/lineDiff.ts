export type DiffRow =
  | { kind: "del" | "add" | "ctx"; text: string }
  | { kind: "gap"; count: number };

/** "… 5 linii bez zmian", with the Polish plural of "linia". */
export function gapLabel(count: number): string {
  const rest = count % 10;
  const hundred = count % 100;
  const word =
    count === 1
      ? "linia"
      : rest >= 2 && rest <= 4 && (hundred < 12 || hundred > 14)
        ? "linie"
        : "linii";
  return `… ${count} ${word} bez zmian`;
}

/** An empty field is no lines. `"".split("\n")` is `[""]`, a blank "−" line. */
function linesOf(text: string): string[] {
  return text === "" ? [] : text.split("\n");
}

/**
 * Line diff of two rule texts (LCS). `"same"` when nothing differs.
 * One unchanged line stays on each side of a change; a longer run becomes a gap.
 */
export function diffLines(before: string, after: string): DiffRow[] | "same" {
  if (before === after) return "same";
  const older = linesOf(before);
  const newer = linesOf(after);
  const rows = older.length;
  const cols = newer.length;
  const score = Array.from({ length: rows + 1 }, () =>
    new Array<number>(cols + 1).fill(0),
  );
  for (let row = rows - 1; row >= 0; row--) {
    const here = score[row] ?? [];
    const below = score[row + 1] ?? [];
    for (let col = cols - 1; col >= 0; col--) {
      here[col] =
        older[row] === newer[col]
          ? (below[col + 1] ?? 0) + 1
          : Math.max(below[col] ?? 0, here[col + 1] ?? 0);
    }
  }

  const ops: { kind: "del" | "add" | "ctx"; text: string }[] = [];
  let row = 0;
  let col = 0;
  while (row < rows && col < cols) {
    if (older[row] === newer[col]) {
      ops.push({ kind: "ctx", text: older[row] ?? "" });
      row += 1;
      col += 1;
    } else if ((score[row + 1]?.[col] ?? 0) >= (score[row]?.[col + 1] ?? 0)) {
      ops.push({ kind: "del", text: older[row] ?? "" });
      row += 1;
    } else {
      ops.push({ kind: "add", text: newer[col] ?? "" });
      col += 1;
    }
  }
  while (row < rows) {
    ops.push({ kind: "del", text: older[row] ?? "" });
    row += 1;
  }
  while (col < cols) {
    ops.push({ kind: "add", text: newer[col] ?? "" });
    col += 1;
  }

  const kept = ops.map(
    (op, index) =>
      op.kind !== "ctx" ||
      ops
        .slice(Math.max(0, index - 1), index + 2)
        .some((near) => near.kind !== "ctx"),
  );
  const out: DiffRow[] = [];
  let skipped = 0;
  for (let index = 0; index < ops.length; index += 1) {
    const op = ops[index];
    if (!op) continue;
    if (!kept[index]) {
      skipped += 1;
      continue;
    }
    if (skipped > 0) {
      out.push({ kind: "gap", count: skipped });
      skipped = 0;
    }
    out.push(op);
  }
  if (skipped > 0) out.push({ kind: "gap", count: skipped });
  return out;
}
