import { isSameColor, repeatedColorNames } from "./colors";
import type { ImportCard, ImportDecision, ImportGroup } from "./schemas";

/** A longer break between two shots starts a new color (spec §2, step 3). To be tuned with the owner. */
export const GROUP_BREAK_MS = 3 * 60_000;

/** Splits the photos of a session by time. The groups and the photos in them are in the order of the shots. */
export function groupByTime<T extends { takenAt: string }>(photos: T[]): T[][] {
  const sorted = [...photos].sort(
    (a, b) => Date.parse(a.takenAt) - Date.parse(b.takenAt),
  );
  const groups: T[][] = [];
  let previous = Number.NEGATIVE_INFINITY;
  for (const photo of sorted) {
    const time = Date.parse(photo.takenAt);
    if (time - previous > GROUP_BREAK_MS) groups.push([]);
    groups.at(-1)?.push(photo);
    previous = time;
  }
  return groups;
}

// ---------- Arranging an import: every function returns new cards ----------

/** The place of a photo in the order of the shots. Photos that come together in one color are put in this order. */
export type ShotRank = (photoId: string) => number;

type NewId = () => string;

const inShotOrder = (ids: string[], rank: ShotRank) =>
  [...ids].sort((a, b) => rank(a) - rank(b));

const groupIdsOf = (card: ImportCard) =>
  card.groups
    .map(({ id }) => id)
    .sort()
    .join();

/**
 * Drops what became empty and forgets the answer about an existing model when the brand, the code or the groups of a card
 * have changed, because it was an answer about something else.
 */
function tidy(before: ImportCard[], after: ImportCard[]): ImportCard[] {
  const previous = new Map(before.map((card) => [card.id, card]));
  return after.flatMap((card) => {
    const groups = card.groups.filter(({ photoIds }) => photoIds.length > 0);
    if (groups.length === 0) return [];
    const next = { ...card, groups };
    const old = previous.get(card.id);
    const isSame =
      old &&
      old.brand === next.brand &&
      old.manufacturerCode === next.manufacturerCode &&
      groupIdsOf(old) === groupIdsOf(next);
    return [isSame ? next : { ...next, decision: null }];
  });
}

export const setCardNames = (
  cards: ImportCard[],
  cardId: string,
  names: Partial<Pick<ImportCard, "brand" | "manufacturerCode">>,
) =>
  tidy(
    cards,
    cards.map((card) => (card.id === cardId ? { ...card, ...names } : card)),
  );

export const setDecision = (
  cards: ImportCard[],
  cardId: string,
  decision: ImportDecision | null,
) => cards.map((card) => (card.id === cardId ? { ...card, decision } : card));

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
 * brand and the code it does not have.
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
    cards,
    cards.map((card) => {
      if (card.id !== targetId)
        return {
          ...card,
          groups: card.groups.filter(({ id }) => !groupIds.includes(id)),
        };
      return {
        ...card,
        brand: card.brand || (emptied.find((c) => c.brand)?.brand ?? ""),
        manufacturerCode:
          card.manufacturerCode ||
          (emptied.find((c) => c.manufacturerCode)?.manufacturerCode ?? ""),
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
    cards,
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
    cards,
    cards.map((card) => {
      const groups = card.groups.flatMap((group) => {
        if (group.id === first.id) return [merged];
        return gone.has(group.id) ? [] : [group];
      });
      if (card !== target) return { ...card, groups };
      return {
        ...card,
        brand: card.brand || (emptied.find((c) => c.brand)?.brand ?? ""),
        manufacturerCode:
          card.manufacturerCode ||
          (emptied.find((c) => c.manufacturerCode)?.manufacturerCode ?? ""),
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
    cards,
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
    cards,
    cards.map((card) => ({
      ...card,
      groups: card.groups.map((group) => ({
        ...group,
        photoIds: group.photoIds.filter((id) => !gone.has(id)),
      })),
    })),
  );
};

/** New photos: one model with one color for every break in time. */
export const addPhotos = (
  cards: ImportCard[],
  photos: Array<{ id: string; takenAt: string }>,
  newId: NewId,
): ImportCard[] => [
  ...cards,
  ...groupByTime(photos).map((group) =>
    emptyCard(newId(), [
      { id: newId(), color: "", photoIds: group.map(({ id }) => id) },
    ]),
  ),
];

const emptyCard = (id: string, groups: ImportGroup[]): ImportCard => ({
  id,
  brand: "",
  manufacturerCode: "",
  decision: null,
  groups,
});

/**
 * The name that two different colors of a model would share in the offers, or null. `joined` are the colors of the model
 * that the card joins. The same color twice is not it: then the answer is "To ten sam kolor".
 */
export function sharedColorName(
  colors: Array<Pick<ImportGroup, "color" | "shade" | "additionalColor">>,
  joined: Array<Pick<ImportGroup, "color" | "shade" | "additionalColor">>,
): string | null {
  const distinct = [...colors, ...joined].filter(
    (color, index, all) =>
      all.findIndex((other) => isSameColor(other, color)) === index,
  );
  return repeatedColorNames(distinct)[0] ?? null;
}
