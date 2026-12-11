import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { assertNodeVersion } from "./tests/support/env/guards";

// Fail fast, before anything else loads (the host default is Node 26).
assertNodeVersion();

const root = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const alias = {
  "@": root("./src"),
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
        // tsconfig has jsx: "preserve" (for Next); tests need the transform.
        oxc: { jsx: { runtime: "automatic" } },
        test: {
          name: "unit",
          environment: "node",
          pool: "threads",
          include: ["tests/unit/**/*.test.ts"],
          setupFiles: ["tests/support/env/unit.ts"],
        },
      },
      {
        resolve: { alias },
        oxc: { jsx: { runtime: "automatic" } },
        // Panel pages import a stylesheet; Vite cannot load the Tailwind PostCSS config written for Next.
        css: { postcss: { plugins: [] } },
        test: {
          name: "int",
          environment: "node",
          // Firestore gRPC is unstable in worker_threads; maxWorkers <= 8 (one SRH token per worker).
          pool: "forks",
          maxWorkers: 4,
          testTimeout: 20_000,
          hookTimeout: 30_000,
          retry: 0,
          include: ["tests/int/**/*.test.ts"],
          setupFiles: ["tests/support/env/int.ts"],
        },
      },
      ...["p24", "allegro", "inpost", "gmc", "resend"].map((area) => ({
        resolve: { alias },
        oxc: { jsx: { runtime: "automatic" as const } },
        test: {
          name: `sandbox:${area}`,
          environment: "node" as const,
          pool: "forks" as const,
          maxWorkers: 1,
          testTimeout: 30_000,
          hookTimeout: 180_000,
          // A paid InPost shipment cannot be cancelled, so a retry would leave a second one.
          retry: area === "inpost" ? 0 : 1,
          include: [`tests/sandbox/${area}/**/*.test.ts`],
          setupFiles: ["tests/support/env/sandbox.ts"],
        },
      })),
    ],
  },
});
