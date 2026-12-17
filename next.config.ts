import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AGENTS.md is written by hand; by default Next.js adds its own agent instructions to it.
  agentRules: false,
  // Dev stacks are opened through https://<slug>-dev.kama-obuwie.pl (scripts/dev-stack.sh)
  // or the DevBucket address in DEV_HOST (devbucket.json).
  allowedDevOrigins: [
    "*.kama-obuwie.pl",
    ...(process.env.DEV_HOST ? [process.env.DEV_HOST] : []),
  ],
  images: {
    unoptimized: true,
    formats: ["image/avif", "image/webp"],
    // Same hosts as the former `domains` list, https only. The Firebase download URL always lives under /v0/b/.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/v0/b/**",
      },
      { protocol: "https", hostname: "storage.googleapis.com" },
      { protocol: "https", hostname: "a.allegroimg.allegrosandbox.pl" },
      { protocol: "https", hostname: "a.allegroimg.pl" },
      { protocol: "https", hostname: "allegroimg.pl" },
      { protocol: "https", hostname: "a.allegroimg.com" },
      { protocol: "https", hostname: "allegro.pl.allegrosandbox.pl" },
    ],
  },
  // Keep WASM Snowball stemmer out of the Turbopack bundles (default for build and dev) — its
  // import.meta.url + readFileSync(wasm) path breaks when rewritten. `puppeteer` is
  // already on Next's built-in list of external packages, so it needs no entry.
  serverExternalPackages: ["multilingual-stemmer"],
  // src/lib/text.ts imports the stemmer in a way the bundler cannot see, so the standalone build (App Hosting) would leave it out.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/multilingual-stemmer/**/*"],
  },
  experimental: {
    agentUpgrade: false,
    serverActions: {
      bodySizeLimit: "128mb",
    },
  },
};

export default nextConfig;
