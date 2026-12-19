import "server-only";

import { setTimeout as sleep } from "node:timers/promises";
import type { z } from "zod";
import { fetchOffersById } from "@/integrations/allegro/bundle-offers";
import { AllegroError } from "@/integrations/allegro/client";
import {
  type AllegroBundle,
  type BundleRefusal,
  createBundle,
  deleteBundle,
  fetchBundle,
  fetchBundles,
  resaveBundle,
} from "@/integrations/allegro/flexible-bundles";
import { allegroOfferUrl } from "@/integrations/allegro/promo-options";
import { DataError, RetryableError } from "@/server/background-actions/errors";
import {
  CLAIM_MS,
  getActiveItems,
  MAX_ATTEMPTS,
  PERFORM_LIMIT_MS,
} from "@/server/background-actions/service";
import type {
  ActionItem,
  BackgroundOperation,
  OperationContext,
  PerformResult,
} from "@/server/background-actions/types";
import { AppError, logError } from "@/server/errors";
import { editedKeys } from "../rules/automation";
import {
  automationActionId,
  MAX_RUN_AGE_MS,
  PUBLISH_OPERATION_TYPE,
  PublishSettingsSchema,
  parsePartItemKey,
  partItemKey,
  proposalHref,
} from "../schemas";
import { refusalOfAccount, statusOf } from "./allegro-refusals";
import { expirePreview } from "./automation-store";
import { replaceOlderIssues, settleAfterPublishing } from "./issues";
import {
  type BundlesOfPart,
  findBundleRefusal,
  findOfferRefusal,
  isAfterCheck,
  isAvailable,
  isConfirmed,
  isSentBundle,
  type Job,
  joinPolish,
  list,
  loadJob,
  NOTHING_CHANGED,
  PAUSE_MS,
  readBundlesOfPart,
  readContent,
  reasonWith,
  type Unanswered,
  whatIsLeft,
} from "./publish-checks";
import { saveRunResult } from "./run-result";
import {
  markAutomaticBundleDeleted,
  markPublishedOnPanelList,
  readBundles,
  savePartProgress,
} from "./store";

/*
 * An automatic bundle that was deleted cannot be brought back, so `deleteConfirmed` is the only call of `deleteBundle`,
 * and it runs only after every check of publish-checks.ts and after the offers to send are saved.
 *
 * The engine drops the result of an attempt that takes over 4 minutes and writes its own reason, without the sentence
 * that the model has no bundle now. So the work ends `LAST_LOOK_MS` and a margin earlier, by itself.
 */

type Context = OperationContext<z.output<typeof PublishSettingsSchema>>;

/** How long Allegro gets to free the offers, and then to display the bundle in all of them. */
const WAIT_MS = 30_000;
const LAST_LOOK_MS = 30_000;
/** The bundle is published: looking for older problems that it solves must not cost its result. */
const EVIDENCE_MS = 5_000;
const RESERVE_MS = LAST_LOOK_MS + 10_000;
/** Less than this left: nothing is deleted, or there would be no time to create the new bundle. */
const CHANGE_MS = 75_000;

/**
 * Creates one bundle on Allegro and first deletes the automatic ones that stand in its way (spec §3.4). One item is one
 * part of a proposal, `partItemKey`. No `repeatRisk`: Allegro refuses a second bundle for the same offers, and the lock
 * of F9 excludes two requests at the same moment.
 */
export const publishOperation: BackgroundOperation<
  typeof PublishSettingsSchema
> = {
  type: PUBLISH_OPERATION_TYPE,
  label: "Zestawy obuwia",
  itemNoun: ["zestaw", "zestawy", "zestawów"],
  settings: PublishSettingsSchema,
  parallelism: 3,

  async perform(item, context) {
    try {
      return await performPart(item, context);
    } catch (error) {
      const last =
        error instanceof DataError || context.attempt >= MAX_ATTEMPTS;
      if (last) await afterFailure(item, context);
      throw error;
    }
  },

  async verify(item, { settings, signal }) {
    const job = await loadJob(settings, item.key);
    const firstOfferId = job?.part.sentOfferIds?.[0];
    // The offers are saved before anything is sent. Without the proposal `perform` refuses and says why.
    if (!job || !firstOfferId) return { status: "not_done" };
    const bundle = await findSentBundle(job, firstOfferId, signal);
    if (!bundle) return { status: "not_done" };
    return { status: "done", result: await finish(job, bundle, signal) };
  },

  /** "Wyświetl we wszystkich": saves the bundle we created again, so Allegro counts again where it is displayed. */
  async resolveWarning(item, { settings, signal }) {
    const job = await loadJob(settings, item.key);
    const firstOfferId = job?.part.sentOfferIds?.[0];
    if (!job || !firstOfferId)
      throw new AppError(
        "CONFLICT",
        "Tej propozycji już nie ma. Przygotuj propozycje od nowa: rozmiary bez zestawu dostaną własną.",
      );
    const bundle = await findSentBundle(job, firstOfferId, signal);
    if (!bundle)
      throw new AppError(
        "CONFLICT",
        "Tego zestawu nie ma już na Allegro. Przygotuj propozycje od nowa.",
      );
    const hidden = hiddenOffers(await displayEverywhere(bundle, signal));
    if (hidden.length > 0)
      throw new AppError(
        "EXTERNAL",
        `Zestaw nadal nie wyświetla się w ${sizesOf(job, hidden)}. Spróbuj ponownie za chwilę.`,
      );
  },

  /** Two last parts that ended at the same moment both saw the other one work. */
  async onFinished(_summary, { settings }) {
    if (settings.runId) await saveRunResult(settings.runId);
  },
};

async function performPart(
  item: ActionItem,
  { actionId, settings, signal, attempt }: Context,
): Promise<PerformResult> {
  // "Ponów" publishes what was corrected after the confirmation, the first attempt only what the person saw.
  const isFirst = attempt === 1 && !item.retriedBy;
  const job = await loadJob(settings, item.key);
  if (!job)
    throw proposalGone(
      item.key,
      whatMayBeLeft(item.key, isFirst, settings),
      settings.runId,
    );
  const run: Run = { job, bundles: null, unanswered: null };
  if (job.runId && Date.now() - job.checkedAt > MAX_RUN_AGE_MS)
    throw dataError(
      run,
      "Od sprawdzenia ofert minęły 24 godziny, więc tego zestawu już nie publikujemy. Przygotuj propozycje od nowa.",
    );
  const { key, version } = job.proposal;
  if (isFirst && settings.versions[key] !== version)
    throw dataError(
      run,
      "Ktoś zmienił tę propozycję. Sprawdź ją i spróbuj ponownie.",
    );
  // The automation leaves a corrected model to people, also when somebody repeats its old attempt ("Ponów").
  if (job.runId) {
    const panel = await readBundles();
    if (editedKeys(panel?.proposals.values() ?? []).has(key))
      throw dataError(
        run,
        "Ktoś poprawił propozycję tego modelu. Opublikuj ją z listy w Zestawach obuwia.",
      );
    // F9 locks numbers of parts, and the list of the panel can give the same offers another number.
    const taken = Object.entries(
      await getActiveItems(PUBLISH_OPERATION_TYPE),
    ).some(
      ([itemKey, holder]) =>
        holder !== actionId && parsePartItemKey(itemKey).key === key,
    );
    if (taken)
      throw retryableError(
        run,
        "Zestaw tego modelu jest właśnie publikowany w innej akcji.",
      );
  }
  const timeLeft = Math.max(0, workEndsAt(item) - Date.now());
  const work = AbortSignal.any([signal, AbortSignal.timeout(timeLeft)]);
  try {
    return await publishPart(item, run, work);
  } catch (error) {
    if (error instanceof DataError || error instanceof RetryableError)
      throw error;
    const refusal = refusalOfAccount(error);
    if (refusal) throw retryableError(run, refusal);
    // Only a read gets here: the changes turn such a refusal into a reason of their own.
    if (isDataRefusal(error))
      throw dataError(
        run,
        `Allegro odmówiło odczytu danych: ${messageOf(error)}`,
      );
    // Unknown outcome: the next attempt starts with `verify`.
    if (attempt < MAX_ATTEMPTS) throw error;
    logError("bundles.publish", error, item.key);
    return lookAfterLastAttempt(run, error, signal);
  }
}

type Run = {
  /** With what this attempt sent and deleted: the proposal in Redis can expire before its end. */
  job: Job;
  /** As read in this attempt and changed by it. Null: not read yet. */
  bundles: BundlesOfPart | null;
  unanswered: Unanswered | null;
};

async function publishPart(
  item: ActionItem,
  run: Run,
  signal: AbortSignal,
): Promise<PerformResult> {
  const { job } = run;
  if (job.part.published)
    throw new DataError(
      "Ten zestaw jest już opublikowany. W tej próbie niczego nie zmieniliśmy.",
      fixOf(job.proposal.key, job.runId && OPEN_PROPOSALS),
    );

  const content = await readContent(job, signal);
  const offerRefusal = findOfferRefusal(job, content);
  // Nothing was sent, so nothing has to be looked up, and Allegro may refuse a question about an unknown offer.
  if (offerRefusal && !job.part.sentOfferIds)
    throw dataError(run, offerRefusal);
  // Last, so it is as fresh as possible when something is deleted.
  const bundles = await readBundlesOfPart(job, signal).catch((error) => {
    throw offerRefusal ? dataError(run, offerRefusal) : error;
  });
  run.bundles = bundles;

  // An earlier attempt created it, and `verify` could not read Allegro.
  const existing = bundles.all.find((bundle) => isSentBundle(job, bundle));
  if (existing) return finish(job, existing, signal);

  if (offerRefusal) throw dataError(run, offerRefusal);
  const bundleRefusal = findBundleRefusal(job, bundles);
  // Only a new check helps, there is nothing to correct in the row.
  if (bundleRefusal) throw dataError(run, bundleRefusal, OPEN_PROPOSALS);

  const slots = content.slots.map((slot) => slot.offerIds);
  const sentOfferIds = slots[0];
  // What a person was shown before this change is not true any more.
  await expirePreview();
  // False: a new check has replaced the proposal.
  const sent = { sentOfferIds, sentVersion: job.proposal.version };
  if (!(await saveProgress(job, { ...sent, published: false })))
    throw proposalGone(item.key, whatIsLeft(job, bundles, null), job.runId);
  run.job = { ...job, part: { ...job.part, ...sent } };

  await deleteConfirmed(item, run, bundles, signal);
  const created = await create(run, slots, signal);
  return finish(run.job, created, signal);
}

/** Only what the fresh read shows in the offers of this part, and of it only what `isConfirmed` allows. */
async function deleteConfirmed(
  item: ActionItem,
  run: Run,
  bundles: BundlesOfPart,
  signal: AbortSignal,
): Promise<void> {
  const { checkId, runId, proposal } = run.job;
  const confirmed = [...bundles.displayed.values()].filter((bundle) =>
    isConfirmed(run.job, bundle),
  );
  if (confirmed.length === 0) return;
  if (workEndsAt(item) - Date.now() < CHANGE_MS)
    throw retryableError(run, "Allegro odpowiadało zbyt wolno.");
  for (const { id } of confirmed) {
    try {
      await change(run, { change: "delete", bundleId: id }, () =>
        deleteBundle(id, signal),
      );
    } catch (error) {
      const reason = `Allegro odmówiło usunięcia automatycznego zestawu: ${messageOf(error)}`;
      if (isDataRefusal(error)) throw dataError(run, reason);
      // Perhaps the way Allegro protects automatic bundles, so it is named, not only "no access".
      if (statusOf(error) === 403) throw retryableError(run, reason);
      throw error;
    }
    bundles.displayed.delete(id);
    bundles.removed = true;
    const automaticBundles = run.job.proposal.automaticBundles.map((bundle) =>
      bundle.id === id ? { ...bundle, deleted: true } : bundle,
    );
    run.job = { ...run.job, proposal: { ...proposal, automaticBundles } };
    await markAutomaticBundleDeleted(checkId, proposal.key, id, runId);
  }
}

/** Remembers a change until Allegro answers it. An answer that surely changed nothing is an answer too. */
async function change<T>(
  run: Run,
  sent: Unanswered,
  send: () => Promise<T>,
): Promise<T> {
  run.unanswered = sent;
  try {
    const answer = await send();
    run.unanswered = null;
    return answer;
  } catch (error) {
    if (isDataRefusal(error) || refusalOfAccount(error)) run.unanswered = null;
    throw error;
  }
}

async function create(
  run: Run,
  slots: string[][],
  signal: AbortSignal,
): Promise<AllegroBundle> {
  const until = performance.now() + WAIT_MS;
  for (;;) {
    const saved = await change(run, { change: "create" }, () =>
      createBundle(slots, signal),
    ).catch((error: unknown) => {
      if (!isDataRefusal(error)) throw error;
      throw dataError(run, `Allegro nie przyjęło zestawu: ${messageOf(error)}`);
    });
    if (saved.ok) return saved.bundle;
    const refusals = saved.refusals.filter(({ code }) => code !== TAKEN);
    if (refusals.length > 0)
      throw dataError(run, await explain(run.job, slots, refusals, signal));
    // Normal right after a delete: Allegro frees the offers with a delay.
    if (performance.now() >= until)
      throw retryableError(
        run,
        "Allegro nadal zgłasza, że w tych ofertach wyświetla się inny zestaw.",
      );
    await sleep(PAUSE_MS, undefined, { signal });
  }
}

/** Nobody looks again after the last attempt, and the engine does not know what is left on Allegro. */
async function lookAfterLastAttempt(
  run: Run,
  failure: unknown,
  signal: AbortSignal,
): Promise<PerformResult> {
  const { job } = run;
  const look = AbortSignal.any([signal, AbortSignal.timeout(LAST_LOOK_MS)]);
  // Read before the request without an answer, so it may no longer be true.
  run.bundles = null;
  try {
    run.bundles = await readBundlesOfPart(job, look);
  } catch (error) {
    logError("bundles.lastLook", error, job.proposal.key);
  }
  const created = run.bundles?.all.find((bundle) => isSentBundle(job, bundle));
  if (created) return finish(job, created, look);
  throw retryableError(
    run,
    failure instanceof AllegroError
      ? "Allegro nie odpowiada."
      : "Nie udało się dokończyć publikacji.",
  );
}

// ---------- The bundle exists ----------

/** Never throws: the bundle is on Allegro, so a failure here is at most a warning. */
async function finish(
  job: Job,
  bundle: AllegroBundle,
  signal: AbortSignal,
): Promise<PerformResult> {
  const shown = await displayEverywhere(bundle, signal);
  const hidden = hiddenOffers(shown);
  const sentOfferIds = job.part.sentOfferIds ?? job.part.offerIds;
  // Not saved, it stays on the list until the next check, and publishing it again is refused.
  const sentVersion = job.part.sentVersion ?? job.proposal.version;
  await saveProgress(job, { sentOfferIds, sentVersion, published: true }).catch(
    (error) => logError("bundles.savePublished", error, job.proposal.key),
  );
  await afterSuccess(job, shown, sentOfferIds, signal);
  return {
    text:
      sentVersion < job.proposal.version
        ? "Zestaw utworzony w wersji sprzed ostatniej poprawki"
        : "Zestaw utworzony",
    href: allegroOfferUrl(sentOfferIds[0]),
    ...(hidden.length > 0 && {
      warning: {
        text: `Zestaw powstał, ale nie wyświetla się w ${sizesOf(job, hidden)}.`,
        buttonLabel: "Wyświetl we wszystkich",
      },
    }),
  };
}

/**
 * Saves our bundle again without changes until it is displayed in all its offers, at most `WAIT_MS`. Returns it as last
 * seen. Never throws. Only for a bundle just created or recognised by `isSentBundle`.
 */
async function displayEverywhere(
  bundle: AllegroBundle,
  signal: AbortSignal,
): Promise<AllegroBundle> {
  let current = bundle;
  const until = performance.now() + WAIT_MS;
  while (
    hiddenOffers(current).length > 0 &&
    performance.now() < until &&
    !signal.aborted
  ) {
    try {
      await sleep(PAUSE_MS, undefined, { signal });
      const fresh = await fetchBundle(current.id, signal);
      if (!fresh) break;
      current = fresh;
      if (hiddenOffers(fresh).length === 0) break;
      const saved = await resaveBundle(fresh, signal);
      if (!saved.ok) {
        const codes = saved.refusals.map(({ code }) => code).join(", ");
        logError("bundles.resave", new Error(`Refused: ${codes}`), current.id);
        break;
      }
      current = saved.bundle;
    } catch (error) {
      logError("bundles.resave", error, current.id);
    }
  }
  return current;
}

const hiddenOffers = ({ slots }: AllegroBundle): string[] =>
  slots
    .filter((slot) => slot.entryPoint)
    .flatMap((slot) => slot.offers)
    .filter((offer) => !offer.entryPoint)
    .map((offer) => offer.id);

/** "rozmiarze 38", "rozmiarach 38, 39 i 40", with several colours "rozmiarach: czarny 38, 39; szary 40". */
function sizesOf({ proposal, part }: Job, offerIds: string[]): string {
  const colours = proposal.model.colours
    .map(({ name, offers }) => ({
      name,
      sizes: offers
        .filter(({ offerId }) => offerIds.includes(offerId))
        .map(({ size }) => size),
    }))
    .filter(({ sizes }) => sizes.length > 0);
  if (part.colours.length > 1)
    return `rozmiarach: ${colours.map(({ name, sizes }) => `${name} ${sizes.join(", ")}`).join("; ")}`;
  const sizes = colours.flatMap((colour) => colour.sizes);
  return `${sizes.length === 1 ? "rozmiarze" : "rozmiarach"} ${joinPolish(sizes)}`;
}

/** The bundle sent by an earlier attempt. The list is filtered first: every bundle on it costs one more request. */
async function findSentBundle(
  job: Job,
  firstOfferId: string,
  signal: AbortSignal,
): Promise<AllegroBundle | null> {
  for (const summary of await fetchBundles(signal, firstOfferId)) {
    if (summary.createdBy !== "USER" || !isAfterCheck(job, summary)) continue;
    const bundle = await fetchBundle(summary.id, signal);
    if (bundle && isSentBundle(job, bundle)) return bundle;
  }
  return null;
}

const saveProgress = (
  { checkId, runId, proposal, part }: Job,
  progress: { sentOfferIds: string[]; sentVersion: number; published: boolean },
): Promise<boolean> =>
  savePartProgress(
    checkId,
    { key: proposal.key, number: part.number },
    progress,
    runId,
  );

// ---------- What else knows about the part ----------

/** These steps only tell others what happened, so a failure of one never changes the outcome of the part. */
async function attemptEach(
  key: string,
  steps: Record<string, () => Promise<void>>,
): Promise<void> {
  for (const [name, step] of Object.entries(steps))
    await step().catch((error) => logError(`bundles.${name}`, error, key));
}

async function afterSuccess(
  { runId, proposal, part }: Job,
  bundle: AllegroBundle,
  sentOfferIds: string[],
  signal: AbortSignal,
): Promise<void> {
  const { key } = proposal;
  const displayedIds = bundle.slots
    .flatMap((slot) => slot.offers)
    .filter((offer) => offer.entryPoint)
    .map((offer) => offer.id);
  const state =
    hiddenOffers(bundle).length > 0
      ? ("warning" as const)
      : ("succeeded" as const);
  await attemptEach(key, {
    settleAfterPublishing: () =>
      settleAfterPublishing(
        key,
        displayedIds,
        AbortSignal.any([signal, AbortSignal.timeout(EVIDENCE_MS)]),
      ),
    ...(runId && {
      ...(state === "warning" && {
        replaceOlderIssues: () =>
          replaceOlderIssues(automationActionId(runId), {
            proposal,
            part: { ...part, published: true },
          }),
      }),
      markPublishedOnPanelList: () =>
        markPublishedOnPanelList(key, part.offerIds, sentOfferIds),
      saveRunResult: () =>
        saveRunResult(runId, { key: partItemKey(key, part.number), state }),
    }),
  });
}

/** The last attempt of a part failed. Nobody waits for a run, so its result and its problems are put in order here. */
async function afterFailure(
  item: ActionItem,
  { actionId, settings }: Context,
): Promise<void> {
  const { runId } = settings;
  if (!runId) return;
  await attemptEach(item.key, {
    replaceOlderIssues: async () => {
      const job = await loadJob(settings, item.key);
      if (job) await replaceOlderIssues(actionId, job);
    },
    saveRunResult: () =>
      saveRunResult(runId, { key: item.key, state: "transient_error" }),
  });
}

// ---------- Failures ----------

/** "Another bundle is displayed in all these offers": the only refusal that passes by itself. */
const TAKEN = "NoEntryPointsException";

/** Our words where those of Allegro mislead: its "try again" for an offer that has ended does not help. */
async function explain(
  job: Job,
  slots: string[][],
  refusals: BundleRefusal[],
  signal: AbortSignal,
): Promise<string> {
  if (!refusals.some(({ code }) => code === "OfferDetailsFetchException"))
    return `Allegro nie przyjęło zestawu: ${refusals.map(({ message }) => message).join(" ")}`;
  const offerIds = slots.flat();
  const offers = await fetchOffersById(offerIds, signal).catch((error) => {
    logError("bundles.explain", error, job.proposal.key);
    return null;
  });
  const ended = offers
    ? offerIds.filter((id) => !isAvailable(offers.get(id)))
    : [];
  if (ended.length === 0)
    return "Allegro nie przyjęło zestawu, bo któraś z jego ofert jest nieaktywna.";
  const names = list(
    ended.map(
      (id) => job.names.get(id) ?? offers?.get(id)?.name ?? `oferta ${id}`,
    ),
  );
  return ended.length === 1
    ? `Oferta ${names} zakończyła się w trakcie publikacji.`
    : `Oferty ${names} zakończyły się w trakcie publikacji.`;
}

/** Allegro read the request and will refuse it again. Nothing was changed. */
function isDataRefusal(error: unknown): boolean {
  const status = statusOf(error);
  return (
    status !== null &&
    status >= 400 &&
    status < 500 &&
    ![401, 403, 408, 429].includes(status)
  );
}

const messageOf = (error: unknown): string =>
  error instanceof AllegroError
    ? error.allegroErrors
        .map(({ userMessage, message }) => userMessage || message)
        .join(" ") || `kod ${error.status}`
    : "";

const OPEN_PROPOSALS = "Otwórz propozycje";

const fixOf = (key: string, label = "Popraw propozycję") => ({
  key,
  label,
  href: proposalHref(key),
});

const dataError = (
  { job, bundles, unanswered }: Run,
  reason: string,
  fixLabel?: string,
): DataError =>
  new DataError(
    reasonWith(reason, whatIsLeft(job, bundles, unanswered)),
    // Nobody corrects the proposals of a run.
    fixOf(job.proposal.key, job.runId ? OPEN_PROPOSALS : fixLabel),
  );

const retryableError = ({ job, bundles, unanswered }: Run, reason: string) =>
  new RetryableError(reasonWith(reason, whatIsLeft(job, bundles, unanswered)));

/** What an earlier attempt deleted was saved with the proposal that is gone. */
function whatMayBeLeft(
  itemKey: string,
  isFirst: boolean,
  { withAutomatic }: z.output<typeof PublishSettingsSchema>,
): string {
  if (isFirst) return NOTHING_CHANGED;
  return withAutomatic.includes(parsePartItemKey(itemKey).key)
    ? "Wcześniejsza próba mogła usunąć automatyczny zestaw Allegro, więc model może nie mieć teraz żadnego zestawu."
    : "W tej próbie niczego nie zmieniliśmy.";
}

const proposalGone = (
  itemKey: string,
  last: string,
  runId?: string,
): DataError =>
  new DataError(
    reasonWith(
      runId
        ? "Danych tego przebiegu automatu już nie ma. Przygotuj propozycje od nowa."
        : "Tej propozycji już nie ma: ktoś przygotował nowe albo minęły 24 godziny. Wybierz model z aktualnej listy.",
      last,
    ),
    fixOf(parsePartItemKey(itemKey).key, OPEN_PROPOSALS),
  );

/** When this attempt has to end by itself, see the top of the file. `deadline` is the end of the claim. */
const workEndsAt = ({ deadline = 0 }: ActionItem): number =>
  deadline - (CLAIM_MS - PERFORM_LIMIT_MS) - RESERVE_MS;
