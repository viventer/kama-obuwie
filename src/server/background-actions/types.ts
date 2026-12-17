/**
 * The contract of background actions (F9, docs/new-version/features/F9-akcje-w-tle/spec.md §5).
 * Types only: the panel imports this file with `import type`. Times are milliseconds since the epoch.
 */
import type { z } from "zod";
import type { Actor } from "@/server/auth/permissions";

/** Spec §5.2, "Stan akcji": the first matching row wins (see `actionStateOf` in store.ts). */
export type ActionState =
  | "running" // trwa: an item waits, runs or retries
  | "resolved" // załatwiona ręcznie
  | "failed" // nieudana: an error, "needs check" or a warning
  | "stopped" // zatrzymana: skipped items, nothing failed
  | "succeeded"; // udana

/** Spec §3.4. `waiting`, `running` and `retrying` are active. They and `needs_check` hold the item's lock. */
export type ItemState =
  | "waiting" // czeka
  | "running" // w toku: claimed by a worker until `deadline`
  | "retrying" // ponawianie: the next automatic attempt is at `nextAttemptAt`
  | "succeeded" // udany
  | "warning" // udany z ostrzeżeniem: `warning` says what is left to do
  | "data_error" // nieudany, błąd danych: `reason` and `fix`
  | "transient_error" // nieudany, błąd przejściowy: `reason` after the last attempt
  | "needs_check" // wymaga sprawdzenia: `check`
  | "skipped"; // pominięty: stopped before it started

export type ActiveItemState = Extract<
  ItemState,
  "waiting" | "running" | "retrying"
>;

/** The number of items in each state. Always equal to the items of the action counted by state. */
export type ItemCounts = Record<ItemState, number>;

/** Who did something. `id` is the users document id, or "system" with the name "System". */
export type Person = { id: string; name: string };

/**
 * A button of the whole action. The panel writes `verb`, the number of succeeded items and `noun` in the form for that
 * number: "Pobierz 1 etykietę", "Pobierz 3 etykiety", "Pobierz 10 etykiet".
 */
export type ResultButton = {
  verb: string;
  /** The forms for 1, for 2–4 (22–24…) and for 5 and more. */
  noun: [one: string, few: string, many: string];
  href: string;
};

/** One row of the list and of the indicator. `bg:actions` holds one per action. */
export type ActionSummary = {
  id: string;
  /** `BackgroundOperation.type`, or "system" for automatic tasks. */
  type: string;
  title: string;
  author: Person;
  startedAt: number;
  /** Set when the action stops being `running`, cleared when it runs again. */
  finishedAt?: number;
  /** The last time an item reached a new state other than `running`. The watchdog ends an action without progress. */
  progressAt: number;
  state: ActionState;
  counts: ItemCounts;
  total: number;
  /** Group order, e.g. colours of a model. Items without a group come last. */
  groups?: string[];
  result?: ResultButton;
  /** The page that shows the result of this action, e.g. the card of a model. The end-of-action message leads there. */
  href?: string;
  /** Set by "Zatrzymaj". While items still run, the action is `running` ("Zatrzymywanie"). Cleared by "Uruchom pominięte". */
  stopped?: { by: Person; at: number };
  /** Set by "Oznacz jako załatwione", cleared by any retry. */
  resolved?: { by: Person; at: number };
  /** Automatic tasks only: failed runs in a row. */
  repeats?: number;
};

/** "Popraw…": where the data is fixed. Items with the same `key` and the same reason form one row. */
export type ItemFix = { key: string; label: string; href: string };

/** What is left to do after a success, e.g. "Włączone, ale odnowi się płatnie 18.12". */
export type ItemWarning = { text: string; buttonLabel: string };

/** "Wykonało się" needs a number from the service, e.g. a shipment number. */
export type NumberField = {
  /** "Numer przesyłki" */
  label: string;
  /** For the hint and the error, e.g. "24 cyfry". */
  format: string;
  /** Source of a RegExp for the whole value after removing spaces, e.g. "^\\d{24}$". Catches typos only. */
  pattern: string;
  /** Why the number is needed, e.g. "Bez numeru nie pobierzemy etykiety do druku." */
  hint: string;
};

/** Shown with `needs_check`: what is not known, where to look and what a repeat risks. */
export type ItemCheck = {
  serviceLabel: string;
  serviceHref: string;
  /** Where to look, e.g. "w InPost": "Sprawdź w InPost…". */
  serviceIn?: string;
  /** Where the number comes from, e.g. "z InPostu": "Przepisz numer z InPostu". */
  serviceFrom?: string;
  /** "Jeśli przesyłka już istnieje, zapłacisz za drugą." */
  repeatRisk: string;
  /** Present when "Wykonało się" asks for a number. */
  number?: NumberField;
};

export type ItemResult = { text?: string; href?: string };

/** One item. `bg:items:<actionId>` holds one per item key. */
export type ActionItem = {
  /** Unique in the action and in the locks of its type, e.g. an order number. Never starts with "@". */
  key: string;
  /** Position at the start, for a stable order. */
  index: number;
  name: string;
  description?: string;
  group?: string;
  imageUrl?: string;
  /** The order, offer or model card. */
  href?: string;
  state: ItemState;
  /** From the service, at most 300 characters, without e-mails or phone numbers. */
  reason?: string;
  fix?: ItemFix;
  warning?: ItemWarning;
  check?: ItemCheck;
  result?: ItemResult;
  /** Attempts since the start or the last manual retry. */
  attempts: number;
  /** `retrying` only. */
  nextAttemptAt?: number;
  /**
   * The end of a claim: of a worker (`running`; one that finds it expired may take the item over), or of a person who
   * settles a `needs_check` or `warning` item right now.
   */
  deadline?: number;
  /** The claim token, so a late worker or a second click cannot save over a newer attempt or decision. */
  claimId?: string;
  /** Who settles the item right now ("Anna już to załatwia"), with `claimId` and `deadline`. */
  claimedBy?: Person;
  /** The next attempt starts with `verify`: the outcome of the previous one is unknown, or a person retried it. */
  verifyFirst?: boolean;
  /** The last manual retry ("Anna już to ponawia"). */
  retriedBy?: Person;
  retriedAt?: number;
  /** Who chose "Nie wykonało się, ponów"; `perform` gets it to record it in the feature's own data. */
  decidedBy?: Person;
  /** Who settled the item by hand ("Wykonało się", the warning button) and when. Cleared by the next attempt. */
  confirmedBy?: Person;
  confirmedAt?: number;
  updatedAt: number;
};

/** The fields of an item given when the action starts. */
export type NewItem = Pick<
  ActionItem,
  "key" | "name" | "description" | "group" | "imageUrl" | "href"
>;

/** `startBackgroundAction(actor, operation, input)`. */
export type StartActionInput<Settings> = {
  /** Made by the browser, so a double click starts one action. */
  id: string;
  title: string;
  items: NewItem[];
  settings: Settings;
  groups?: string[];
  result?: ResultButton;
  href?: string;
};

/** What an operation gets with every call. */
export type OperationContext<Settings> = {
  actionId: string;
  /** Who started the action. */
  author: Person;
  /** As chosen when the action started. Orders and offers are read fresh by the operation. */
  settings: Settings;
  /**
   * Aborts after 4 minutes. `perform` MUST pass it to every HTTP call: a call that goes on after the abort may finish
   * after the next attempt's `verify` said "not done", and the item is done twice.
   */
  signal: AbortSignal;
  /** 1, 2 or 3; counted again from 1 after a manual retry. */
  attempt: number;
  /** Who chose "Nie wykonało się, ponów" before this attempt. */
  decidedBy?: Person;
};

/** A success. Failures are thrown: `DataError(reason, fix)`, `RetryableError(reason)`, anything else is unknown. */
export type PerformResult = ItemResult & { warning?: ItemWarning };

export type VerifyResult =
  | { status: "done"; result: PerformResult }
  | { status: "not_done" }
  | { status: "unknown" };

/**
 * What a feature gives the engine for one kind of action (spec §5.1). Methods are declared as methods, so an operation
 * with its own settings type fits the registry of all operations.
 */
export type BackgroundOperation<SettingsSchema extends z.ZodType = z.ZodType> =
  {
    type: string;
    /** For the "Rodzaj" filter, e.g. "Wyróżnienia". */
    label: string;
    /** The item in the forms for 1, 2–4 and 5+, e.g. ["zamówienie", "zamówienia", "zamówień"]. Default: "element". */
    itemNoun?: [one: string, few: string, many: string];
    settings: SettingsSchema;
    /** QStash parallelism for this type: the feature knows the limits of its service. */
    parallelism: number;
    /** Present when a repeat can charge twice, refund or duplicate: an unknown outcome then needs a person. */
    repeatRisk?: {
      text: string;
      serviceLabel: string;
      serviceHref(item: ActionItem): string;
      /** `ItemCheck.serviceIn`, e.g. "w InPost". */
      serviceIn?: string;
      /** `ItemCheck.serviceFrom`, e.g. "z InPostu". */
      serviceFrom?: string;
    };
    perform(
      item: ActionItem,
      context: OperationContext<z.output<SettingsSchema>>,
    ): Promise<PerformResult>;
    verify(
      item: ActionItem,
      context: OperationContext<z.output<SettingsSchema>>,
    ): Promise<VerifyResult>;
    /** "Wykonało się" with a number: checks it in the service and saves it like `perform` would. Throws `DataError` when it does not fit. */
    confirmManually?: {
      field: NumberField;
      confirm(
        item: ActionItem,
        number: string,
        context: OperationContext<z.output<SettingsSchema>>,
      ): Promise<PerformResult>;
    };
    /** The feature's button of a `warning` item. Throws when it fails; the item then stays as it was. */
    resolveWarning?(
      item: ActionItem,
      context: OperationContext<z.output<SettingsSchema>>,
    ): Promise<void>;
    /** After the whole action succeeded. Must be safe to run twice. */
    onFinished?(
      summary: ActionSummary,
      context: Omit<
        OperationContext<z.output<SettingsSchema>>,
        "attempt" | "decidedBy"
      >,
    ): Promise<void>;
  };

/**
 * An automatic task (spec §3.6), shown as the failed action `system:<key>` with one item. "Ponów" of such an action goes
 * only through `getSystemTask(key).rerun`, never through `retryItems`: the store refuses the `system` type.
 */
export type SystemTask = {
  key: string;
  title: string;
  rerun(actor: Actor): Promise<void>;
};

/** A QStash message to `POST /api/jobs/background-actions`. */
export type JobMessage =
  | { kind: "item"; actionId: string; type: string; key: string }
  | { kind: "watchdog"; actionId: string; type: string };

/** `GET /api/background-actions`. */
export type BackgroundActionsResponse = {
  /** The user id of the viewer, for "Tylko moje" and the end-of-action message. */
  viewerId: string;
  /** Newest first. */
  actions: ActionSummary[];
  /** `?items=1`: items of failed and running actions; `?id=`: all items of that action. Sorted by `index`. */
  items?: Record<string, ActionItem[]>;
  /** type → label, for the "Rodzaj" filter. */
  labels: Record<string, string>;
  /** type → `itemNoun` of the operation, or ["element", "elementy", "elementów"]. Every type of `labels`. */
  nouns: Record<string, [string, string, string]>;
};

/** Result of `searchItems`: the matching items of each action, newest action first. */
export type ItemSearchResult = { actionId: string; items: ActionItem[] };

/** Result of a retry: items that started again and items someone else already retried. */
export type RetryOutcome = {
  retried: string[];
  alreadyActive: Array<{ key: string; by?: Person }>;
};
