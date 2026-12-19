import "server-only";

import { aiRulesDoc } from "@/server/ai/rules";
import {
  AI_RULES_FIELD_MAX,
  type AiRulesArea,
  type AiRulesVersion,
  AiRulesVersionSchema,
} from "@/server/ai/schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import { personOf } from "@/server/background-actions/service";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { RestoreAiRulesInput, SaveAiRulesInput } from "../schemas";
import { type CatalogArea, defaultsOf, rulesArea } from "./rulesAreas";

/**
 * "Zapisz" (F12 spec §4.2, §6.2): one transaction writes `aiRules/{area}/versions/{n+1}` and the new `aiRules/{area}`,
 * with `changedFields` worked out here. `fields` must hold every field the area has in code, no more and no less.
 * Refusals, nothing written:
 * - `AppError("CONFLICT", CONFLICT_TEXT)`: the current version is newer than `baseVersion`. CONFLICT_TEXT is
 *   "Ktoś zapisał nowszą wersję (N, Imię Nazwisko, HH:MM). Skopiuj swoje zmiany i otwórz obszar ponownie." with the
 *   number, `updatedByName` and the time of the current version in Europe/Warsaw, formatted here.
 * - `AppError("INVALID", "Pole „<label>” ma N znaków, najwyżej 6000.")`: a field over `AI_RULES_FIELD_MAX`, the first
 *   one in the order of the page. N is `length.toLocaleString("pl-PL")`, as the counter of the page shows it.
 * - `AppError("INVALID", "Nieprawidłowe dane.")`: a field the area does not have, or a field of the area missing.
 * The same content saved again by the same person from the same base, when that save made version `baseVersion + 1`,
 * succeeds with that version instead of a conflict.
 */
export async function saveAiRules(
  actor: Actor,
  input: SaveAiRulesInput,
): Promise<{ version: number }> {
  authorize(actor, "panel.access");
  const catalog = areaOf(input.area);
  const keys = catalog.fields.map(({ key }) => key);
  const given = Object.keys(input.fields);
  if (
    given.length !== keys.length ||
    !keys.every((key) => Object.hasOwn(input.fields, key))
  )
    throw invalid();
  for (const { key, label } of catalog.fields) {
    const { length } = input.fields[key];
    if (length > AI_RULES_FIELD_MAX)
      throw new AppError(
        "INVALID",
        `Pole „${label}” ma ${length.toLocaleString("pl-PL")} znaków, najwyżej ${AI_RULES_FIELD_MAX}.`,
      );
  }
  return write(actor, catalog, input.baseVersion, {
    fields: Object.fromEntries(keys.map((key) => [key, input.fields[key]])),
    note: input.note === "" ? null : input.note,
    restoredFrom: null,
  });
}

/**
 * "Przywróć": saves the content of `version` (0 = the defaults from code) as a new version with `restoredFrom` and the
 * note "Przywrócono wersję N" or "Przywrócono wersję z kodu". A field the restored version lacks takes its default.
 * Refusals: the same CONFLICT as `saveAiRules` when the current version is newer than `baseVersion`, and
 * `AppError("NOT_FOUND", …)` for a version that does not exist.
 */
export async function restoreAiRules(
  actor: Actor,
  input: RestoreAiRulesInput,
): Promise<{ version: number }> {
  authorize(actor, "panel.access");
  const catalog = areaOf(input.area);
  const defaults = defaultsOf(catalog);
  let source: Record<string, string> = defaults;
  if (input.version > 0) {
    const snapshot = await aiRulesDoc(input.area)
      .collection("versions")
      .doc(String(input.version))
      .get();
    if (!snapshot.exists)
      throw new AppError("NOT_FOUND", "Tej wersji zasad nie ma.");
    source = AiRulesVersionSchema.parse(snapshot.data()).fields;
  }
  return write(actor, catalog, input.baseVersion, {
    fields: Object.fromEntries(
      catalog.fields.map(({ key }) => [key, source[key] ?? defaults[key]]),
    ),
    note:
      input.version === 0
        ? "Przywrócono wersję z kodu"
        : `Przywrócono wersję ${input.version}`,
    restoredFrom: input.version,
  });
}

type Content = Pick<AiRulesVersion, "fields" | "note" | "restoredFrom">;

async function write(
  actor: Actor,
  catalog: CatalogArea,
  baseVersion: number,
  content: Content,
): Promise<{ version: number }> {
  const author = await personOf(actor);
  const { area } = catalog;
  const ref = aiRulesDoc(area);
  const version = await adminDB.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const current = snapshot.exists
      ? AiRulesVersionSchema.parse(snapshot.data())
      : null;
    const currentVersion = current?.version ?? 0;
    if (current && currentVersion !== baseVersion) {
      // A second click, or the action sent again, after its save went through.
      if (
        currentVersion === baseVersion + 1 &&
        current.updatedBy === author.id &&
        current.restoredFrom === content.restoredFrom &&
        sameFields(current.fields, content.fields)
      )
        return currentVersion;
      if (currentVersion > baseVersion) throw conflict(current);
    }
    if (currentVersion !== baseVersion) throw invalid();

    // The first save compares with the defaults. Later, a field the previous version lacks (code added it since) is new
    // in the history, so it counts as changed.
    const previous = current?.fields ?? defaultsOf(catalog);
    const next: AiRulesVersion = {
      area,
      version: currentVersion + 1,
      ...content,
      changedFields: Object.keys(content.fields).filter(
        (key) =>
          !Object.hasOwn(previous, key) ||
          content.fields[key] !== previous[key],
      ),
      updatedBy: author.id,
      updatedByName: author.name,
      updatedAt: new Date().toISOString(),
    };
    transaction.create(
      ref.collection("versions").doc(String(next.version)),
      next,
    );
    transaction.set(ref, next);
    return next.version;
  });
  return { version };
}

function areaOf(area: AiRulesArea): CatalogArea {
  const catalog = rulesArea(area);
  if (!catalog) throw invalid();
  return catalog;
}

const sameFields = (
  a: Record<string, string>,
  b: Record<string, string>,
): boolean =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.keys(a).every((key) => a[key] === b[key]);

const invalid = () => new AppError("INVALID", "Nieprawidłowe dane.");

const TIME = new Intl.DateTimeFormat("pl-PL", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Warsaw",
});

const conflict = ({ version, updatedByName, updatedAt }: AiRulesVersion) =>
  new AppError(
    "CONFLICT",
    `Ktoś zapisał nowszą wersję (${version}, ${updatedByName}, ${TIME.format(new Date(updatedAt))}). Skopiuj swoje zmiany i otwórz obszar ponownie.`,
  );
