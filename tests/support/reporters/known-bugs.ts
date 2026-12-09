import { mkdirSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import type { Reporter, TestModule } from "vitest/node";

const BUG = /^\[BUG ([^\]]+)\] (.*)$/;
const GAP = /^\[GAP ([^\]]+)\] (.*)$/;

interface Entry {
  id: string;
  kind: "bug" | "gap";
  test: string;
  file: string;
  /** bug: confirmed (objaw nadal występuje) | broken (test nie działa albo błąd naprawiony: czerwony); gap: skipped. */
  status: "confirmed" | "broken" | "skipped";
}

/** Na końcu przebiegu drukuje listę znanych błędów i luk sandboksów oraz zapisuje test-results/known-bugs.json. */
export default class KnownBugsReporter implements Reporter {
  onTestRunEnd(modules: ReadonlyArray<TestModule>): void {
    const entries: Entry[] = [];
    for (const mod of modules) {
      for (const t of mod.children.allTests()) {
        const bug = BUG.exec(t.name);
        const gap = GAP.exec(t.name);
        const match = bug ?? gap;
        if (!match) continue;
        const state = t.result().state;
        entries.push({
          id: match[1],
          kind: bug ? "bug" : "gap",
          test: match[2],
          file: relative(process.cwd(), mod.moduleId),
          status: gap ? "skipped" : state === "passed" ? "confirmed" : "broken",
        });
      }
    }
    if (entries.length === 0) return;

    const lines = ["", "Znane błędy (knownBug):"];
    const bugs = entries.filter((e) => e.kind === "bug");
    for (const e of bugs) lines.push(`  ${e.id.padEnd(8)} ${e.status.toUpperCase().padEnd(10)} ${e.test}  (${e.file})`);
    const gaps = entries.filter((e) => e.kind === "gap");
    if (gaps.length > 0) {
      lines.push("Luki sandboksów (sandboxGap):");
      for (const e of gaps) lines.push(`  ${e.id.padEnd(12)} ${e.test}  (${e.file})`);
    }
    console.log(lines.join("\n") + "\n");

    mkdirSync("test-results", { recursive: true });
    writeFileSync("test-results/known-bugs.json", JSON.stringify(entries, null, 2) + "\n");
  }
}
