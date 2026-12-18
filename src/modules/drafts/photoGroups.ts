import { isSameColor, repeatedColorNames } from "./colors";
import type { ImportCard, ImportGroup } from "./schemas";

/** A longer break between two shots starts a new color (spec §2, step 3). */
export const GROUP_BREAK_MS = 3 * 60_000;

/**
 * The colors of the middle of a shot: shares of 8 hues × 4 saturations × 4 brightnesses, summing to 1. Null when the
 * photo could not be read.
 */
export type Appearance = number[];

/** The side of the square the photo is scaled to, squeezed, before `appearanceOf`. */
export const APPEARANCE_SIDE = 64;
/** Left out on every side: the edges show mostly the background. */
const MARGIN = 8;

/** From the RGBA pixels of the photo scaled to `APPEARANCE_SIDE` × `APPEARANCE_SIDE`. */
export function appearanceOf(rgba: ArrayLike<number>): Appearance {
  const shares = new Array<number>(128).fill(0);
  let count = 0;
  for (let y = MARGIN; y < APPEARANCE_SIDE - MARGIN; y++)
    for (let x = MARGIN; x < APPEARANCE_SIDE - MARGIN; x++) {
      const at = (y * APPEARANCE_SIDE + x) * 4;
      const [h, s, v] = hsv(
        rgba[at] ?? 0,
        rgba[at + 1] ?? 0,
        rgba[at + 2] ?? 0,
      );
      shares[(h >> 5) * 16 + (s >> 6) * 4 + (v >> 6)] += 1;
      count++;
    }
  return shares.map((share) => share / count);
}

/** Hue, saturation and value, each 0–255. */
function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range === 0) return [0, 0, max];
  const sixths =
    r === max
      ? (g - b) / range
      : g === max
        ? 2 + (b - r) / range
        : 4 + (r - g) / range;
  const hue = (sixths / 6 + 1) % 1;
  return [Math.floor(hue * 255), Math.floor((range / max) * 255), max];
}

/** 0 for the same colors, 1 for colors with nothing in common (Bhattacharyya). */
export function appearanceDistance(a: Appearance, b: Appearance): number {
  let common = 0;
  for (let index = 0; index < a.length; index++)
    common += Math.sqrt((a[index] ?? 0) * (b[index] ?? 0));
  return 1 - common;
}

/**
 * How unlike the shots on both sides of a place must be to start a new color there. Set on three sessions of the
 * owner (2026-12-18, 201 photos, drawn in Chromium): every value from 0.16 to 0.22 split them the same way.
 */
export const APPEARANCE_BREAK = 0.18;
/**
 * Shots compared on each side. Only the most alike pair counts, so a shot of the sole just after a new model, which
 * looks like no other, does not start a color: the next shot is like the one before the sole.
 */
const WINDOW = 3;

/**
 * Splits the photos of a session into colors: after a break in time, and where the shoe on the photos changes. The
 * groups and the photos in them are in the order of the shots.
 */
export function groupShots<
  T extends { takenAt: string; appearance: Appearance | null },
>(photos: T[]): T[][] {
  const sorted = [...photos].sort(
    (a, b) => Date.parse(a.takenAt) - Date.parse(b.takenAt),
  );
  const groups: T[][] = [];
  sorted.forEach((photo, index) => {
    const previous = sorted[index - 1];
    const breaks =
      !previous ||
      Date.parse(photo.takenAt) - Date.parse(previous.takenAt) >
        GROUP_BREAK_MS ||
      looksDifferent(groups.at(-1) ?? [], sorted.slice(index, index + WINDOW));
    if (breaks) groups.push([]);
    groups.at(-1)?.push(photo);
  });
  return groups;
}

function looksDifferent(
  group: Array<{ appearance: Appearance | null }>,
  next: Array<{ appearance: Appearance | null }>,
): boolean {
  const known = (shots: typeof group) =>
    shots.flatMap(({ appearance }) => (appearance ? [appearance] : []));
  const before = known(group.slice(-WINDOW));
  const after = known(next);
  if (before.length === 0 || after.length === 0) return false;
  const closest = Math.min(
    ...before.flatMap((a) => after.map((b) => appearanceDistance(a, b))),
  );
  return closest > APPEARANCE_BREAK;
}

// ---------- Arranging an import: every function returns new cards ----------

/** The place of a photo in the order of the shots. Photos that come together in one color are put in this order. */
export type ShotRank = (photoId: string) => number;

type NewId = () => string;

const inShotOrder = (ids: string[], rank: ShotRank) =>
  [...ids].sort((a, b) => rank(a) - rank(b));

/** Drops what became empty. */
const tidy = (cards: ImportCard[]): ImportCard[] =>
  cards.flatMap((card) => {
    const groups = card.groups.filter(({ photoIds }) => photoIds.length > 0);
    return groups.length === 0 ? [] : [{ ...card, groups }];
  });

export const setGroupColor = (
  cards: ImportCard[],
  groupId: string,
  color: Pick<ImportGroup, "color" | "shade" | "additionalColor">,
) =>
  cards.map((card) => ({
    ...card,
    groups: card.groups.map((group) =>
      group.id === groupId ? { ...group, ...color } : group,
    ),
  }));

/**
 * Puts whole colors into the card `targetId`: joining models. A card that loses all its colors gives the target the
 * brand and the code it does not have (only old imports have them).
 */
export function moveColors(
  cards: ImportCard[],
  groupIds: string[],
  targetId: string,
): ImportCard[] {
  const moved = cards
    .filter(({ id }) => id !== targetId)
    .flatMap(({ groups }) => groups.filter(({ id }) => groupIds.includes(id)));
  const emptied = cards.filter(
    ({ id, groups }) =>
      id !== targetId && groups.every((group) => groupIds.includes(group.id)),
  );
  return tidy(
    cards.map((card) => {
      if (card.id !== targetId)
        return {
          ...card,
          groups: card.groups.filter(({ id }) => !groupIds.includes(id)),
        };
      return {
        ...card,
        brand: card.brand || emptied.find((c) => c.brand)?.brand,
        manufacturerCode:
          card.manufacturerCode ||
          emptied.find((c) => c.manufacturerCode)?.manufacturerCode,
        groups: [...card.groups, ...moved],
      };
    }),
  );
}

/** Each of the colors becomes a model of its own, after the one it was in. The last color of a model stays. */
export function splitColors(
  cards: ImportCard[],
  groupIds: string[],
  newId: NewId,
): ImportCard[] {
  return tidy(
    cards.flatMap((card) => {
      const chosen = card.groups.filter(({ id }) => groupIds.includes(id));
      // With every color of the card chosen, the first one keeps the card and its names.
      const leaving =
        chosen.length === card.groups.length ? chosen.slice(1) : chosen;
      return [
        {
          ...card,
          groups: card.groups.filter((group) => !leaving.includes(group)),
        },
        ...leaving.map((group) => emptyCard(newId(), [group])),
      ];
    }),
  );
}

/** "To ten sam kolor": the groups become the first of them, which takes the color it does not have from the others. */
export function mergeColors(
  cards: ImportCard[],
  groupIds: string[],
  rank: ShotRank,
): ImportCard[] {
  const all = cards.flatMap(({ groups }) => groups);
  const [first, ...rest] = all.filter(({ id }) => groupIds.includes(id));
  if (!first || rest.length === 0) return cards;
  const named = [first, ...rest].find(({ color }) => color) ?? first;
  const merged: ImportGroup = {
    id: first.id,
    color: named.color,
    shade: named.shade,
    additionalColor: named.additionalColor,
    photoIds: inShotOrder(
      [first, ...rest].flatMap(({ photoIds }) => photoIds),
      rank,
    ),
  };
  const gone = new Set(rest.map(({ id }) => id));
  const target = cards.find(({ groups }) => groups.includes(first));
  const emptied = cards.filter(
    (card) => card !== target && card.groups.every(({ id }) => gone.has(id)),
  );
  return tidy(
    cards.map((card) => {
      const groups = card.groups.flatMap((group) => {
        if (group.id === first.id) return [merged];
        return gone.has(group.id) ? [] : [group];
      });
      if (card !== target) return { ...card, groups };
      return {
        ...card,
        brand: card.brand || emptied.find((c) => c.brand)?.brand,
        manufacturerCode:
          card.manufacturerCode ||
          emptied.find((c) => c.manufacturerCode)?.manufacturerCode,
        groups,
      };
    }),
  );
}

export type PhotoTarget =
  | { kind: "group"; groupId: string }
  /** A new color in the model of the first of the photos, or a new model after it. */
  | { kind: "newColor" }
  | { kind: "newModel" };

export function movePhotos(
  cards: ImportCard[],
  photoIds: string[],
  target: PhotoTarget,
  rank: ShotRank,
  newId: NewId,
): ImportCard[] {
  const moving = new Set(photoIds);
  const source = cards
    .flatMap((card) => card.groups.map((group) => ({ card, group })))
    .find(({ group }) => group.photoIds.some((id) => moving.has(id)));
  if (!source) return cards;
  const without = (group: ImportGroup): ImportGroup => ({
    ...group,
    photoIds: group.photoIds.filter((id) => !moving.has(id)),
  });
  const newGroup = (): ImportGroup => ({
    id: newId(),
    color: "",
    photoIds: inShotOrder(photoIds, rank),
  });
  return tidy(
    cards.flatMap((card) => {
      const groups = card.groups.flatMap((group) => {
        if (target.kind === "group" && group.id === target.groupId)
          return [
            {
              ...group,
              photoIds: inShotOrder(
                [...without(group).photoIds, ...photoIds],
                rank,
              ),
            },
          ];
        if (target.kind === "newColor" && group.id === source.group.id)
          return [without(group), newGroup()];
        return [without(group)];
      });
      const next = { ...card, groups };
      return target.kind === "newModel" && card.id === source.card.id
        ? [next, emptyCard(newId(), [newGroup()])]
        : [next];
    }),
  );
}

export const removePhotos = (cards: ImportCard[], photoIds: string[]) => {
  const gone = new Set(photoIds);
  return tidy(
    cards.map((card) => ({
      ...card,
      groups: card.groups.map((group) => ({
        ...group,
        photoIds: group.photoIds.filter((id) => !gone.has(id)),
      })),
    })),
  );
};

/** New photos: one model with one color for every break (`groupShots`). */
export const addPhotos = (
  cards: ImportCard[],
  photos: Array<{
    id: string;
    takenAt: string;
    appearance: Appearance | null;
  }>,
  newId: NewId,
): ImportCard[] => [
  ...cards,
  ...groupShots(photos).map((group) =>
    emptyCard(newId(), [
      { id: newId(), color: "", photoIds: group.map(({ id }) => id) },
    ]),
  ),
];

const emptyCard = (id: string, groups: ImportGroup[]): ImportCard => ({
  id,
  groups,
});

/**
 * The name that two different colors of a model would share in the offers, or null. The same color twice is not it: then
 * the answer is "To ten sam kolor".
 */
export function sharedColorName(
  colors: Array<Pick<ImportGroup, "color" | "shade" | "additionalColor">>,
): string | null {
  const distinct = colors.filter(
    (color, index, all) =>
      all.findIndex((other) => isSameColor(other, color)) === index,
  );
  return repeatedColorNames(distinct)[0] ?? null;
}
