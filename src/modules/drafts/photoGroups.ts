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
