import { addCalendarDays, getPolandDateString } from "@/lib/datetime";
import type { CategoryPlan } from "@/modules/quantity-discounts/plan";
import type { LastRun } from "@/modules/quantity-discounts/schemas";

// The texts of the page. Those about the next run come only from the plan of the category, which the run uses too.

/** "Damskie › Sandały" of a category, by its id. */
export type CategoryName = (categoryId: string) => string;

type Forms = readonly [one: string, few: string, many: string];

/** The Polish form for a count: 1 rabat, 2–4 rabaty (but 12–14 rabatów), 5 rabatów. */
function pluralForm(count: number, [one, few, many]: Forms): string {
  if (count === 1) return one;
  const lastTwo = count % 100;
  const lastDigit = count % 10;
  return lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
}

/** "3 oferty". */
export const countLabel = (count: number, forms: Forms): string =>
  `${count} ${pluralForm(count, forms)}`;

/** "1 ofertę", "2 oferty", "5 ofert". */
export const offers = (count: number): string =>
  countLabel(count, ["ofertę", "oferty", "ofert"]);

/** "1 rabat", "2 rabaty", "5 rabatów". */
export const discounts = (count: number): string =>
  countLabel(count, ["rabat", "rabaty", "rabatów"]);

/** "a", "a i b", "a, b i c". */
const listed = (items: string[]): string =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} i ${items[items.length - 1]}`;

const unique = <T>(items: T[]): T[] => [...new Set(items)];

/** "−20% na 88 ofert". */
export const discountOnOffers = ({
  percentage,
  offerCount,
}: {
  percentage: number;
  offerCount: number;
}): string => `−${percentage}% na ${offers(offerCount)}`;

/** The offers a run sends: every active one, without those another category still holds. */
export const sentOffers = (plan: CategoryPlan): number =>
  plan.activeOfferIds.length - plan.blocked.length;

/** "Rabat teraz": a line for every discount, and what to say under them. */
export function currentDiscount(plan: CategoryPlan): {
  lines: string[];
  note: string | null;
} {
  const { owned, manual, action } = plan;
  const replaced =
    action.type === "rebuild" && owned.some((discount) => discount.takenOver);
  const lines = [
    ...(replaced || owned.length > 1
      ? owned.map(discountOnOffers)
      : owned.map(({ percentage }) => `−${percentage}%`)),
    ...manual.map(discountOnOffers),
  ];
  let note: string | null = null;
  if (replaced) {
    note =
      owned.length > 1
        ? "przejęte, do zastąpienia"
        : "przejęty, do zastąpienia";
  } else if (manual.length > 0) {
    note = manual.length > 1 ? "założone ręcznie" : "założony ręcznie";
  } else if (owned.length > 0 && owned.every(({ suspended }) => suspended)) {
    note = "wstrzymany przez Allegro";
  }
  return { lines: lines.length > 0 ? lines : ["brak"], note };
}

/** Under the number of active offers: how many are outside the discount that the system made. */
export const uncoveredCount = (plan: CategoryPlan): number =>
  !plan.excluded && plan.owned.some((discount) => !discount.takenOver)
    ? plan.uncovered.length
    : 0;

/** "2 zajęte przez rabat kategorii Damskie › Sandały", a line for every category that holds offers of this one. */
export const blockedTexts = (
  plan: CategoryPlan,
  nameOf: CategoryName,
): string[] =>
  unique(plan.blocked.map(({ categoryId }) => categoryId)).map((holder) => {
    const count = plan.blocked.filter(
      ({ categoryId }) => categoryId === holder,
    ).length;
    return `${countLabel(count, ["zajęta", "zajęte", "zajętych"])} przez rabat kategorii ${nameOf(holder)}`;
  });

/** The only manual discount is already what a run would create, so after a take-over it stays. */
export const alreadyFits = (plan: CategoryPlan, percentage: number): boolean =>
  plan.manual.length === 1 &&
  plan.owned.length === 0 &&
  plan.uncovered.length === 0 &&
  plan.manual[0].kind === "cross" &&
  plan.manual[0].forEachQuantity === 2 &&
  plan.manual[0].percentage === percentage;

function rebuildText(
  plan: CategoryPlan,
  { percentage, reasons }: { percentage: number; reasons: string[] },
): string {
  if (plan.owned.some((discount) => discount.takenOver)) {
    return `Zastąpi ręczny rabat: −${percentage}% na ${offers(sentOffers(plan))}`;
  }
  const parts: string[] = [];
  if (reasons.includes("several")) {
    parts.push(`połączy ${discounts(plan.owned.length)} w jeden`);
  }
  if (reasons.includes("threshold")) {
    parts.push("ustawi rabat na 2. przedmiot");
  }
  if (reasons.includes("percentage")) {
    const old = unique(plan.owned.map((discount) => discount.percentage))
      .filter((value) => value !== percentage)
      .map((value) => `−${value}%`);
    parts.push(`zmieni ${listed(old)} na −${percentage}%`);
  }
  if (reasons.includes("new_offers")) {
    parts.push(`doda ${offers(plan.uncovered.length)}`);
  }
  if (reasons.includes("moved_offer")) {
    parts.push("odda oferty przeniesione do innej kategorii");
  }
  const text = listed(parts);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Następny przebieg" of one category. */
export function nextRun(plan: CategoryPlan, nameOf: CategoryName): string {
  const { action } = plan;
  switch (action.type) {
    case "create":
      return `Utworzy rabat na ${offers(sentOffers(plan))}`;
    case "rebuild":
      return rebuildText(plan, action);
    case "remove":
      return "Usunie rabat";
    case "error":
      return "Błąd: ponad 1000 aktywnych ofert, limit Allegro";
  }
  switch (action.reason) {
    case "up_to_date":
      return "Bez zmian";
    case "excluded":
      return "Nic, kategoria wyłączona";
    case "too_few":
      return "Nic, potrzebne są 2 aktywne oferty";
    case "too_few_accepted":
      return "Nic, potrzebne są 2 oferty przyjęte przez Allegro";
    case "manual": {
      const others = unique(
        plan.manual.flatMap((discount) => discount.otherCategoryIds),
      );
      if (others.length > 0) {
        return `Nic. Ten rabat obejmuje też ${listed(others.map(nameOf))}, usuń go w Allegro`;
      }
      return plan.manual.length > 1
        ? "Nic, bo rabaty założono ręcznie"
        : "Nic, bo rabat założono ręcznie";
    }
  }
}

const clock = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/Warsaw",
  hour: "numeric",
  minute: "2-digit",
});
const day = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/Warsaw",
  day: "numeric",
  month: "long",
});
const dayWithYear = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/Warsaw",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "Dziś o 3:00", "Wczoraj o 3:00", "12 grudnia o 3:00" in Warsaw time. */
function moment(at: string, now: string): string {
  const date = new Date(at);
  const onDay = getPolandDateString(date);
  const today = getPolandDateString(new Date(now));
  const label =
    onDay === today
      ? "Dziś"
      : onDay === addCalendarDays(today, -1)
        ? "Wczoraj"
        : (onDay.slice(0, 4) === today.slice(0, 4) ? day : dayWithYear).format(
            date,
          );
  return `${label} o ${clock.format(date)}`;
}

/** The result of the last run. `justNow`: it ended while the page was open. */
export function lastRunText(
  lastRun: LastRun | null,
  now: string,
  justNow: boolean,
): string {
  if (!lastRun) return "Jeszcze nie uruchomiono.";
  const when = justNow ? "Przed chwilą" : moment(lastRun.at, now);
  const changes = [
    lastRun.created && `utworzone ${lastRun.created}`,
    lastRun.rebuilt && `przebudowane ${lastRun.rebuilt}`,
    lastRun.removed && `usunięte ${lastRun.removed}`,
    lastRun.failed && `nieudane ${lastRun.failed}`,
  ].filter(Boolean);
  if (lastRun.error !== null) {
    return `${when}: ${["przerwany", ...changes].join(", ")}.`;
  }
  if (changes.length === 0) return `${when}: bez zmian.`;
  if (lastRun.unchanged) changes.push(`bez zmian ${lastRun.unchanged}`);
  return `${when}: ${changes.join(", ")}.`;
}

/** Above the table after a run that did not end well, or null. */
export function failureText(lastRun: LastRun | null): string | null {
  if (!lastRun) return null;
  if (lastRun.error !== null) {
    const failed =
      lastRun.failed > 0 ? ` Nieudane kategorie: ${lastRun.failed}.` : "";
    return `Ostatni przebieg nie udał się: ${lastRun.error}${failed}`;
  }
  if (lastRun.failed === 0) return null;
  const categories = pluralForm(lastRun.failed, [
    "kategorii",
    "kategoriach",
    "kategoriach",
  ]);
  return `Ostatni przebieg nie udał się w ${lastRun.failed} ${categories}. Powody i „Ponów” są w „Akcjach w tle”.`;
}
