/** The same on the server and in the browser, so a page renders the same text in both. */
const TIME_ZONE = "Europe/Warsaw";

const polishRules = new Intl.PluralRules("pl-PL");

/** `countLabel` of the background actions is not a public file of that module. */
const counted = (count: number, one: string, few: string, many: string) => {
  const rule = polishRules.select(count);
  return `${count} ${rule === "one" ? one : rule === "few" ? few : many}`;
};

export const photosText = (n: number) =>
  counted(n, "zdjęcie", "zdjęcia", "zdjęć");
export const colorsText = (n: number) =>
  counted(n, "kolor", "kolory", "kolorów");
export const modelsText = (n: number) =>
  counted(n, "model", "modele", "modeli");

export const importDate = (iso: string) =>
  new Date(iso).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "2-digit",
    timeZone: TIME_ZONE,
  });

export const shotTime = (iso: string | undefined) =>
  iso
    ? new Date(iso).toLocaleTimeString("pl-PL", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: TIME_ZONE,
      })
    : "";
