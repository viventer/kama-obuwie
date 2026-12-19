// A local dev stack (DEV_STACK=1) must never reach production data or accounts.
// The server refuses to start when any setting points outside the sandboxes.
// Allowlist, not a denylist: any project other than the dev one is refused.
export const DEV_FIREBASE_PROJECT_IDS = ["kama-obuwie-ap"];

type Check = {
  name: string;
  ok: (value: string | undefined) => boolean;
  hint: string;
};

const isSandboxUrl = (value: string | undefined) =>
  value !== undefined && /sandbox/i.test(value);

const CHECKS: Check[] = [
  {
    name: "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
    ok: (value) => !!value && DEV_FIREBASE_PROJECT_IDS.includes(value),
    hint: "musi wskazywać projekt Firebase dev",
  },
  {
    name: "NEXT_PUBLIC_ALLEGRO_BASE_URL",
    ok: isSandboxUrl,
    hint: "musi wskazywać sandbox Allegro",
  },
  {
    name: "NEXT_PUBLIC_ALLEGRO_API_BASE_URL",
    ok: isSandboxUrl,
    hint: "musi wskazywać sandbox Allegro",
  },
  {
    name: "NEXT_PUBLIC_P24_BASE_URL",
    ok: isSandboxUrl,
    hint: "musi wskazywać sandbox Przelewy24",
  },
  {
    name: "NEXT_PUBLIC_P24_API_BASE_URL",
    ok: isSandboxUrl,
    hint: "musi wskazywać sandbox Przelewy24",
  },
  {
    name: "NEXT_PUBLIC_INPOST_API_BASE_URL",
    ok: (value) => !value || isSandboxUrl(value),
    hint: "musi wskazywać sandbox InPost albo być pusty",
  },
  {
    name: "INPOST_GLOBAL_BASE_URL",
    ok: (value) => !value || value === "https://stage-api.inpost-group.com",
    hint: "musi wskazywać środowisko testowe InPost albo być pusty",
  },
  {
    name: "UPSTASH_REDIS_URL",
    ok: (value) => !!value && !/upstash\.io/i.test(value),
    hint: "musi wskazywać lokalny Redis stacka",
  },
  {
    name: "QSTASH_URL",
    ok: (value) => !!value && !/upstash\.io/i.test(value),
    hint: "musi wskazywać lokalny QStash stacka",
  },
  {
    name: "NEXT_PUBLIC_NODE_ENV",
    ok: (value) => value !== "production",
    hint: "nie może być production",
  },
];

export function assertDevStackIsIsolated(): void {
  if (process.env.DEV_STACK !== "1") return;

  const failures = CHECKS.filter((check) => !check.ok(process.env[check.name]));
  if (failures.length === 0) return;

  const details = failures
    .map((check) => `- ${check.name}: ${check.hint}`)
    .join("\n");
  throw new Error(
    `DEV_STACK=1, ale konfiguracja nie jest odizolowana od produkcji:\n${details}`,
  );
}
