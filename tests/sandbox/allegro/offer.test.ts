import { afterAll, expect, it } from "vitest";
import { allegroCreateOwnOffer, allegroEndOwnOffers, allegroOfferPublicationStatus } from "../../drivers/integrations/allegro";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";

const prefix = sandboxDataPrefix();
const name = `${prefix}x buty testowe`;

afterAll(async () => {
  await allegroEndOwnOffers(prefix);
});

it("konto AL1 tworzy nieaktywną ofertę z prefiksem przebiegu i usuwa ten szkic", async () => {
  const created = await allegroCreateOwnOffer(name);
  expect(created.name.startsWith(prefix)).toBe(true);
  expect(await allegroEndOwnOffers(prefix)).toContain(created.id);
  expect(await allegroOfferPublicationStatus(created.id)).toBe("GONE");
});
