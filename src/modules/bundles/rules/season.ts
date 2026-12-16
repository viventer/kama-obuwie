import type { Season } from "@/modules/catalog/schemas";

/** Calendar seasons by the month of a day "YYYY-MM-DD" in Warsaw: III–V spring, and so on. */
export function seasonOfDate(date: string): Season {
  const month = Number(date.slice(5, 7));
  if (month >= 3 && month <= 5) return "wiosna";
  if (month >= 6 && month <= 8) return "lato";
  if (month >= 9 && month <= 11) return "jesień";
  return "zima";
}
