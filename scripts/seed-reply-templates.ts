/**
 * Wczytuje szablony odpowiedzi F10 (spec §8) do pustej kolekcji `replyTemplates`. Ręcznie, raz. Niczego nie nadpisuje:
 * gdy kolekcja ma choć jeden dokument, kończy z błędem.
 *
 *   node --env-file=.env.local --conditions=react-server --import tsx scripts/seed-reply-templates.ts
 *
 * Bez flagi działa tylko na projekcie dev. Produkcja wymaga `--production` i zgody właściciela. Teksty są w
 * `src/modules/customer-service/server/reply-texts.ts` i przed wdrożeniem mają być zaakceptowane.
 */
import { DEV_FIREBASE_PROJECT_IDS } from "@/lib/devStackGuard";
import { seedReplyTemplates } from "@/modules/customer-service/server/seed-templates";

async function main() {
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";
  const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  const isDev = emulator || DEV_FIREBASE_PROJECT_IDS.includes(project);
  if (!isDev && !process.argv.includes("--production")) {
    console.error(
      `Refusing: ${project || "no project"} is not a dev project. Production needs --production and the owner's consent.`,
    );
    process.exit(1);
  }
  const written = await seedReplyTemplates();
  console.log(`Written to ${project}: ${written.join(", ")}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
