import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { assertNodeVersion } from "./tests/support/env/guards";

// Fail fast: przed załadowaniem czegokolwiek innego (host domyślnie ma Node 26).
assertNodeVersion();

const root = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const alias = {
  "@": root("./"),
  "server-only": root("./tests/support/shims/empty.ts"),
  "next/headers": root("./tests/support/shims/next/headers.ts"),
  "next/cache": root("./tests/support/shims/next/cache.ts"),
};

export default defineConfig({
  test: {
    allowOnly: false,
    projects: [
      {
        resolve: { alias },
        // tsconfig ma jsx: "preserve" (dla Next); testy potrzebują transformacji.
        oxc: { jsx: { runtime: "automatic" } },
        test: {
          name: "unit",
          environment: "node",
          pool: "threads",
          include: ["tests/unit/**/*.test.ts"],
          setupFiles: ["tests/support/env/unit.ts"],
        },
      },
    ],
  },
});
