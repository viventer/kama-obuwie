/**
 * Adds or removes a hostname in Firebase Auth "Authorized domains" of the dev project,
 * so Google sign-in works on https://<slug>-dev.kama-obuwie.pl.
 *
 *   node --env-file=.env.local --import tsx scripts/dev-stack/authorized-domains.ts add <host>
 *   node --env-file=.env.local --import tsx scripts/dev-stack/authorized-domains.ts remove <host>
 *   node --env-file=.env.local --import tsx scripts/dev-stack/authorized-domains.ts list
 */
import { cert } from "firebase-admin/app";
import { z } from "zod";

const PRODUCTION_FIREBASE_PROJECT_IDS = ["kama-obuwie-ap"];
const DEV_HOST_PATTERN = /^[a-z0-9-]+-dev\.kama-obuwie\.pl$/;

const envSchema = z.object({
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL: z.string().min(1),
  FIREBASE_PRIVATE_KEY: z.string().min(1),
});

const configSchema = z.object({
  authorizedDomains: z.array(z.string()).default([]),
});

async function main() {
  const [command, host] = process.argv.slice(2);
  const env = envSchema.parse(process.env);
  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

  if (PRODUCTION_FIREBASE_PROJECT_IDS.includes(projectId)) {
    throw new Error(`Odmowa: ${projectId} to projekt produkcyjny`);
  }
  if (command !== "list" && (!host || !DEV_HOST_PATTERN.test(host))) {
    throw new Error(`Nieprawidłowa domena środowiska: ${host ?? "(brak)"}`);
  }

  const credential = cert({
    projectId,
    clientEmail: env.NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL,
    privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  });
  const { access_token } = await credential.getAccessToken();
  const url = `https://identitytoolkit.googleapis.com/admin/v2/projects/${projectId}/config`;
  const headers = {
    Authorization: `Bearer ${access_token}`,
    "Content-Type": "application/json",
  };

  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Odczyt konfiguracji Auth: ${response.status} ${await response.text()}`);
  }
  const { authorizedDomains } = configSchema.parse(await response.json());

  if (command === "list") {
    console.log(authorizedDomains.join("\n"));
    return;
  }

  const next =
    command === "add"
      ? Array.from(new Set([...authorizedDomains, host]))
      : command === "remove"
        ? authorizedDomains.filter((domain) => domain !== host)
        : null;
  if (!next) throw new Error(`Nieznana komenda: ${command}`);
  if (next.length === authorizedDomains.length && next.every((d, i) => d === authorizedDomains[i])) {
    return;
  }

  const update = await fetch(`${url}?updateMask=authorizedDomains`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ authorizedDomains: next }),
  });
  if (!update.ok) {
    throw new Error(`Zapis konfiguracji Auth: ${update.status} ${await update.text()}`);
  }
  console.log(`${command === "add" ? "Dodano" : "Usunięto"} ${host}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
