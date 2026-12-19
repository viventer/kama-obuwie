"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/admin/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { succeededItems } from "@/modules/background-actions/components/indicator/logic";
import { SEASONS, type Season } from "@/modules/catalog/schemas";
import { startCheckAction } from "../actions";
import { useAutomation } from "../hooks/useAutomation";
import { useAutomationDialog } from "../hooks/useAutomationDialog";
import {
  failedCheckItem,
  isManualPublishAction,
  isPublishAction,
  useBundleActions,
} from "../hooks/useBundleActions";
import { useProposals } from "../hooks/useProposals";
import { useResolvedItems } from "../hooks/useResolvedItems";
import { useSelection } from "../hooks/useSelection";
import { useWindowFocus } from "../hooks/useWindowFocus";
import type {
  BundleAutomationView,
  BundlesView,
  Candidate,
  Proposal,
  StartCheckInput,
} from "../schemas";
import AutomationBar from "./AutomationBar";
import AutomationDialogs from "./AutomationDialogs";
import AutomationNotices from "./AutomationNotices";
import BundleStatus, { STATUS_ID } from "./BundleStatus";
import {
  ConfirmPublishDialog,
  PrepareAgainDialog,
  type PublishRequest,
} from "./Dialogs";
import { momentLabel, pluralForm, SET_FORMS, seasonLabel } from "./format";
import ModelPicker from "./ModelPicker";
import {
  busyKeys,
  changedSlots,
  isReady,
  publishFailures,
  publishSummary,
  type SlotChange,
  unpublishedParts,
} from "./model";
import {
  BrokenBundlesNotice,
  MissingSeasonsNotice,
  SEASONS_PAGE,
  SeasonChangedNotice,
} from "./Notices";
import {
  AllHaveBundles,
  CheckFailed,
  CheckFailedNotice,
  Checking,
  NeverChecked,
} from "./PageStates";
import {
  addCategoryId,
  changeButtonId,
  type PickerTarget,
} from "./ProposalDetails";
import ProposalRow, { rowId, toggleId } from "./ProposalRow";

const HEADING_ID = "bundles-heading";

const TABS: Array<{ list: Proposal["list"]; label: string }> = [
  { list: "new", label: "Nowe" },
  { list: "older", label: "Starsze bez zestawu" },
  { list: "attention", label: "Wymagają uwagi" },
];

const STALE_PROPOSAL =
  "Ktoś zmienił tę propozycję. Zamknij okno i spróbuj jeszcze raz.";

/** The whole page. It holds the tab, the open rows and the windows. */
export default function BundlesScreen({
  view,
  automation,
  readAt,
}: {
  view: BundlesView;
  /** The part about the nightly automation. */
  automation: BundleAutomationView;
  /** When the server read `view` and `automation`. */
  readAt: number;
}) {
  const source = useBundleActions(readAt);
  const { proposals, saving, save } = useProposals(view);
  const run = useRunAction();
  const { showToast } = useToast();
  const router = useRouter();
  /** After a refusal or a lost answer: what the page shows may be old. */
  const reload = () => {
    router.refresh();
    source.refresh();
  };
  const focus = useWindowFocus(HEADING_ID);
  const { check, checkState } = view;
  const checking = checkState.status === "running";
  const candidates: ReadonlyMap<string, Candidate> = new Map(
    view.candidates.map((candidate) => [candidate.key, candidate]),
  );

  // ---------- Publishing ----------

  const actions = source.data?.actions.filter(isPublishAction) ?? [];
  const checkedAt = check ? Date.parse(check.finishedAt) : 0;
  // The failures of the automation are shown only by its own part: its parts are numbered by its own snapshot.
  const sinceCheck = actions
    .filter(
      (action) => isManualPublishAction(action) && action.startedAt > checkedAt,
    )
    .sort((a, b) => b.startedAt - a.startedAt);
  const failures = publishFailures(
    proposals,
    sinceCheck
      .filter((action) => action.state !== "resolved")
      .map((action) => source.data?.items?.[action.id] ?? []),
  );
  // A failure settled by hand is not shown any more, but its proposal is still not chosen by itself.
  const settled = publishFailures(
    proposals,
    useResolvedItems(source, sinceCheck),
  );
  const busy = busyKeys(view.publishingItemKeys);
  const publishing =
    view.publishingItemKeys.length > 0 ||
    actions.some((action) => action.state === "running");
  const selection = useSelection(
    check?.id,
    proposals,
    busy,
    new Set([...failures.keys(), ...settled.keys()]),
  );
  const sets = selection.selected.reduce(
    (sum, proposal) => sum + unpublishedParts(proposal).length,
    0,
  );
  const canPublish = sets > 0 && saving.size === 0;

  // ---------- Season and check ----------

  const checkedSeason =
    check?.season ??
    (checkState.status === "failed" ? checkState.season : view.defaultSeason);
  const [season, setSeason] = useState<Season>(checkedSeason);
  const [seasonOf, setSeasonOf] = useState(check?.id);
  if (check?.id !== seasonOf) {
    setSeasonOf(check?.id);
    setSeason(checkedSeason);
  }

  const [message, setMessage] = useState("");
  const [starting, setStarting] = useState(false);
  const startingNow = useRef(false);
  /** Where the focus goes once the next render is on the screen, when the element that had it is gone. */
  const [focusRequest, setFocusRequest] = useState<{
    id: string;
    from?: HTMLElement;
  } | null>(null);
  useEffect(() => {
    if (!focusRequest) return;
    // A frame later: a tab that has just been chosen shows its rows one render after the choice.
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body || active === focusRequest.from)
        document
          .getElementById(focusRequest.id)
          ?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);

  const startCheck = async (
    chosen: Season,
    discardedEdits: StartCheckInput["discardedEdits"],
  ) => {
    if (startingNow.current) return;
    startingNow.current = true;
    setStarting(true);
    // One id per click: a double click starts one check.
    const result = await run(
      startCheckAction({
        id: crypto.randomUUID(),
        season: chosen,
        discardedEdits,
      }),
    );
    startingNow.current = false;
    setStarting(false);
    if (!result) {
      reload();
      return;
    }
    source.refresh({ now: true });
    setFocusRequest({ id: HEADING_ID });
  };

  /** The corrections as the window lists them: these and no others are given up. */
  const [again, setAgain] = useState<{
    open: boolean;
    season: Season;
    edits: Array<{ key: string; version: number; name: string }>;
  }>({ open: false, season, edits: [] });

  /** New proposals replace the corrections, so they are named first. */
  const prepare = (chosen: Season) => {
    if (blocked) return;
    const edits = proposals
      .filter((proposal) => proposal.edited)
      .map(({ key, version, model }) => ({ key, version, name: model.name }));
    if (edits.length === 0) {
      void startCheck(chosen, []);
      return;
    }
    focus.remember();
    setAgain({ open: true, season: chosen, edits });
  };

  // For those who do not see the page change.
  const wasChecking = useRef(checking);
  useEffect(() => {
    if (wasChecking.current && checkState.status === "idle")
      setMessage("Propozycje są gotowe");
    wasChecking.current = checking;
  }, [checking, checkState.status]);

  // ---------- Tabs and rows ----------

  const [tab, setTab] = useState<Proposal["list"]>("new");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  /** A row to scroll to. `focus`: false when the window of a model gives the focus back by itself. */
  const [reveal, setReveal] = useState<{ key: string; focus: boolean } | null>(
    null,
  );

  /** Opens the row of a model. False: it is not on the list. */
  const showModel = (key: string): boolean => {
    const proposal = proposals.find((item) => item.key === key);
    setHighlighted(proposal ? key : null);
    if (!proposal) return false;
    setTab(proposal.list);
    setExpanded((now) => new Set(now).add(key));
    setReveal({ key, focus: true });
    return true;
  };

  // "Popraw propozycję". The parameter is taken out of the address, so the same link works again.
  const requested = useSearchParams().get("model");
  useEffect(() => {
    if (!requested) return;
    setMissing(!showModel(requested));
    // A tick later: on the first load the router of Next patches `history` in an effect that runs after this one.
    const timer = setTimeout(() =>
      window.history.replaceState(null, "", window.location.pathname),
    );
    return () => clearTimeout(timer);
  }, [requested]);

  useEffect(() => {
    if (!reveal) return;
    // After the tab has shown its rows, and after the router's own scroll of the navigation.
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById(rowId(reveal.key));
      row?.scrollIntoView({ block: "start" });
      if (!reveal.focus) return;
      const toggle = document.getElementById(toggleId(reveal.key));
      (toggle && !toggle.matches(":disabled") ? toggle : row)?.focus({
        preventScroll: true,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [reveal]);

  const inTab = (list: Proposal["list"]) =>
    proposals.filter((proposal) => proposal.list === list);

  const toggleRow = (key: string) => {
    setHighlighted(null);
    setExpanded((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  /** The server may move a changed proposal to another tab: follow it. */
  const follow = (proposal: Proposal) => {
    if (proposal.list === tab) return;
    setTab(proposal.list);
    setReveal({ key: proposal.key, focus: false });
  };

  // A row that leaves the list while the focus is in it gives the focus to its neighbour.
  const focusedRow = useRef<{ key: string; index: number } | null>(null);
  const rememberRow = (target: EventTarget) => {
    const key = (target as HTMLElement)
      .closest<HTMLElement>("[data-proposal]")
      ?.getAttribute("data-proposal");
    focusedRow.current = key
      ? { key, index: inTab(tab).findIndex((item) => item.key === key) }
      : null;
  };
  useLayoutEffect(() => {
    const last = focusedRow.current;
    if (!last || document.activeElement !== document.body) return;
    if (proposals.some((proposal) => proposal.key === last.key)) return;
    focusedRow.current = null;
    const listed = inTab(tab);
    const next = listed[Math.min(last.index, listed.length - 1)];
    document
      .getElementById(next ? toggleId(next.key) : HEADING_ID)
      ?.focus({ preventScroll: true });
  });

  /** Tabs that showed proposals during this visit: empty now, they were published. */
  const filled = useRef(new Set<Proposal["list"]>());
  for (const proposal of proposals) filled.current.add(proposal.list);
  // A proposal that the automation published has left the list too.
  const published = actions.some(
    (action) => action.startedAt > checkedAt && succeededItems(action) > 0,
  );

  // ---------- The window of a model ----------

  const [picker, setPicker] = useState<{
    open: boolean;
    target: PickerTarget;
    nonce: number;
  } | null>(null);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);

  const openPicker = (target: PickerTarget) => {
    focus.remember();
    setPickerError(null);
    setPicker((now) => ({ open: true, target, nonce: (now?.nonce ?? 0) + 1 }));
  };
  const closePicker = () => setPicker((now) => now && { ...now, open: false });

  const choose = async (candidate: Candidate) => {
    const target = picker?.target;
    const proposal = proposals.find((item) => item.key === target?.key);
    if (!target || !proposal) return;
    const change: SlotChange =
      target.kind === "addCategory"
        ? { kind: "addCategory", to: candidate.key }
        : target.kind === "add"
          ? { kind: "add", category: target.category, to: candidate.key }
          : {
              kind: "change",
              category: target.category,
              from: target.from,
              to: candidate.key,
            };
    const slots = changedSlots(proposal, change);
    if (!slots) {
      setPickerError(STALE_PROPOSAL);
      return;
    }
    setPickerError(null);
    setChosen(candidate.key);
    const result = await save(proposal, slots);
    setChosen(null);
    if (!result) return;
    if ("error" in result) {
      setPickerError(result.error);
      return;
    }
    const slot = result.proposal.slots.find((item) =>
      item.modelKeys.includes(candidate.key),
    );
    focus.redirect(
      slot
        ? changeButtonId(
            proposal.key,
            slot.category.allegroCategoryId,
            slot.modelKeys.indexOf(candidate.key),
          )
        : toggleId(proposal.key),
    );
    follow(result.proposal);
    setMessage(`Zapisano zmianę w propozycji ${proposal.model.name}`);
    closePicker();
  };
  // One function for the whole life of the page, so the memoized rows of the window stay.
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  const onChoose = useCallback(
    (candidate: Candidate) => void chooseRef.current(candidate),
    [],
  );

  const remove = async (
    proposal: Proposal,
    change: Extract<SlotChange, { kind: "remove" }>,
    button: HTMLElement,
  ) => {
    const slots = changedSlots(proposal, change);
    if (!slots) return;
    const result = await save(proposal, slots);
    if (!result) return;
    if ("error" in result) {
      showToast(result.error, "error");
      return;
    }
    const { key, model } = proposal;
    // Too few categories now: it stays unchosen also after one is added again.
    if (!isReady(result.proposal)) selection.setChecked(key, false);
    follow(result.proposal);
    const slot = result.proposal.slots.find(
      (item) => item.category.allegroCategoryId === change.category,
    );
    setFocusRequest({
      id: slot ? changeButtonId(key, change.category, 0) : addCategoryId(key),
      from: button,
    });
    setMessage(
      `Usunięto ${candidates.get(change.from)?.name ?? "model"} z propozycji ${model.name}`,
    );
  };

  // ---------- The confirmation ----------

  const [confirm, setConfirm] = useState<{
    open: boolean;
    request: PublishRequest;
  } | null>(null);

  const openConfirm = () => {
    if (!check || !canPublish || publishBlocked) return;
    focus.remember();
    setConfirm({
      open: true,
      request: {
        input: {
          // Once per opening of the window.
          id: crypto.randomUUID(),
          checkId: check.id,
          proposals: selection.selected.map(({ key, version }) => ({
            key,
            version,
          })),
        },
        summary: publishSummary(selection.selected),
      },
    });
  };
  const closeConfirm = () =>
    setConfirm((now) => now && { ...now, open: false });

  // ---------- The automation ----------

  const listShown = !checking && !!check && proposals.length > 0;
  const automationDialog = useAutomationDialog();
  const auto = useAutomation({
    view: automation,
    dialog: automationDialog,
    otherWindowOpen: !!picker?.open || !!confirm?.open || again.open,
    readActions: () => source.refresh({ now: true }),
    say: setMessage,
    showModel: (key) => {
      if (!listShown) return false;
      setMissing(false);
      return showModel(key);
    },
  });
  // The automation works on the same bundles: the manual start waits, editing of proposals does not.
  const blocked =
    auto.manualBlocked ??
    (publishing
      ? "Poczekaj na koniec publikacji"
      : checking || starting
        ? "Trwa sprawdzanie"
        : undefined);
  const publishBlocked = auto.manualBlocked;

  // ---------- The page ----------

  const listed = !checking && check ? check : null;
  const failure =
    checkState.status === "failed"
      ? failedCheckItem(source.data, checkedAt)
      : undefined;
  let main: React.ReactNode;
  if (checking) main = <Checking />;
  else if (!check)
    main =
      checkState.status === "failed" ? (
        <CheckFailed
          failure={failure}
          onRetry={() => prepare(checkState.season)}
        />
      ) : (
        <NeverChecked onPrepare={() => prepare(season)} />
      );
  else if (proposals.length === 0)
    main = <AllHaveBundles checkedAt={momentLabel(check.finishedAt, readAt)} />;
  else
    main = (
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as Proposal["list"]);
          setHighlighted(null);
          setMissing(false);
        }}
      >
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-background py-3">
          <TabsList>
            {TABS.map(({ list, label }) => (
              <TabsTrigger key={list} value={list}>
                {label} <span>{inTab(list).length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">
              Sprawdzono {momentLabel(check.finishedAt, readAt)}
              {check.modelsWithoutCategory > 0 &&
                `, pominięto ${check.modelsWithoutCategory} ${pluralForm(check.modelsWithoutCategory, ["model", "modele", "modeli"])} bez kategorii`}
            </span>
            <Button
              type="button"
              variant="important"
              className="aria-disabled:cursor-default aria-disabled:opacity-50"
              aria-disabled={!canPublish || !!publishBlocked}
              aria-describedby={
                publishBlocked ? "bundle-publish-blocked" : undefined
              }
              title={publishBlocked}
              onClick={openConfirm}
            >
              {sets > 0
                ? `Opublikuj ${sets} ${pluralForm(sets, SET_FORMS)}`
                : "Opublikuj"}
            </Button>
            {publishBlocked && (
              <span id="bundle-publish-blocked" className="sr-only">
                {publishBlocked}
              </span>
            )}
          </div>
        </div>
        {TABS.map(({ list }) => (
          <TabsContent key={list} value={list}>
            {inTab(list).length === 0 ? (
              <p className="px-4 py-8 text-sm text-muted-foreground">
                {published && filled.current.has(list)
                  ? "Wszystkie propozycje z tej zakładki są opublikowane."
                  : "W tej zakładce nie ma propozycji."}
              </p>
            ) : (
              <ul
                className="m-0 flex list-none flex-col gap-2 p-0"
                onFocus={(event) => rememberRow(event.target)}
              >
                {inTab(list).map((proposal) => (
                  <ProposalRow
                    key={proposal.key}
                    proposal={proposal}
                    candidates={candidates}
                    season={check.season}
                    checked={selection.isChecked(proposal)}
                    busy={busy.has(proposal.key)}
                    saving={saving.has(proposal.key)}
                    open={expanded.has(proposal.key)}
                    highlighted={highlighted === proposal.key}
                    failures={failures.get(proposal.key) ?? []}
                    onCheckedChange={(checked) =>
                      selection.setChecked(proposal.key, checked)
                    }
                    onToggle={() => toggleRow(proposal.key)}
                    onPick={openPicker}
                    onRemove={(change, button) =>
                      void remove(proposal, change, button)
                    }
                  />
                ))}
              </ul>
            )}
          </TabsContent>
        ))}
      </Tabs>
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1
          id={HEADING_ID}
          tabIndex={-1}
          className="w-fit text-2xl font-medium outline-none focus-visible:outline-2 focus-visible:outline-ring"
        >
          Zestawy obuwia
        </h1>
        <p className="text-sm text-muted-foreground">
          Modele, w których nie wyświetla się żaden Wasz zestaw.
        </p>
      </div>

      <AutomationNotices
        view={automation}
        readAt={readAt}
        rereading={auto.rereading}
        fallbackId={HEADING_ID}
        onRetry={auto.retry}
        onCheckModel={auto.checkModel}
      />
      {automation.settings && (
        <AutomationBar
          view={automation}
          enabled={auto.enabled}
          checking={auto.checking}
          locked={auto.locked}
          runLocked={auto.runLocked}
          justFinished={auto.justFinished}
          readAt={readAt}
          onToggle={auto.toggle}
          onRun={auto.start}
          onSeeChanges={auto.seeChanges}
          onShowSkipped={auto.showSkipped}
        />
      )}

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="text-lg font-medium">Propozycje ręczne</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span
              id="bundle-season-label"
              className="text-sm text-muted-foreground"
            >
              Sezon
            </span>
            <Select
              value={season}
              onValueChange={(value) => setSeason(value as Season)}
            >
              <SelectTrigger
                className="w-36"
                aria-labelledby="bundle-season-label"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SEASONS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {seasonLabel(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button asChild variant="ghost">
              <Link href={SEASONS_PAGE}>Sezony kategorii</Link>
            </Button>
            <Button
              type="button"
              className="aria-disabled:cursor-default aria-disabled:opacity-50"
              aria-disabled={!!blocked}
              aria-describedby={blocked ? "bundle-blocked" : undefined}
              title={blocked}
              onClick={() => prepare(season)}
            >
              <RefreshCw aria-hidden />
              Przygotuj propozycje
            </Button>
            {blocked && (
              <span id="bundle-blocked" className="sr-only">
                {blocked}
              </span>
            )}
          </div>
        </div>

        {check && !checking && season !== check.season && (
          <SeasonChangedNotice />
        )}
        {missing && (
          <p role="status" className="rounded-xs border px-4 py-3 text-sm">
            Tej propozycji nie ma już na liście.
          </p>
        )}
        {listed && checkState.status === "failed" && (
          <CheckFailedNotice
            failure={failure}
            checkedAt={momentLabel(listed.finishedAt, readAt)}
            onRetry={() => prepare(checkState.season)}
          />
        )}
        {listed && (
          <>
            <MissingSeasonsNotice categories={listed.categoriesWithoutSeason} />
            <BrokenBundlesNotice bundles={listed.brokenBundles} />
          </>
        )}
        <BundleStatus source={source} />
        {main}
      </div>

      <p role="status" className="sr-only">
        {message}
      </p>

      {picker && (
        <ModelPicker
          key={picker.nonce}
          open={picker.open}
          target={picker.target}
          proposal={proposals.find((item) => item.key === picker.target.key)}
          candidates={view.candidates}
          season={check?.season ?? season}
          saving={saving.has(picker.target.key)}
          chosen={chosen}
          error={pickerError}
          onChoose={onChoose}
          // Closed only by the saved choice while it is on its way.
          onClose={() => {
            if (!chosen) closePicker();
          }}
          onCloseAutoFocus={focus.onCloseAutoFocus}
        />
      )}
      {confirm && (
        <ConfirmPublishDialog
          open={confirm.open}
          request={confirm.request}
          onClose={closeConfirm}
          onRefused={reload}
          onCloseAutoFocus={focus.onCloseAutoFocus}
          onStarted={() => {
            selection.markSent(
              confirm.request.input.proposals.map(({ key }) => key),
            );
            focus.redirect(STATUS_ID);
            closeConfirm();
            source.refresh({ now: true });
            setMessage("Publikacja uruchomiona, działa w tle");
            // Sent from deep in the list: the block of the action is at the top.
            window.scrollTo({ top: 0 });
          }}
        />
      )}
      <AutomationDialogs
        dialog={automationDialog}
        onEnable={() => auto.save(true)}
        onConfirmRun={auto.confirmRun}
        onCancelRun={(runId) => void auto.cancelRun(runId)}
      />
      <PrepareAgainDialog
        open={again.open}
        models={again.edits.map(({ name }) => name)}
        onClose={() => setAgain((now) => ({ ...now, open: false }))}
        onCloseAutoFocus={focus.onCloseAutoFocus}
        onConfirm={() => {
          setAgain((now) => ({ ...now, open: false }));
          focus.redirect(HEADING_ID);
          void startCheck(
            again.season,
            again.edits.map(({ key, version }) => ({ key, version })),
          );
        }}
      />
    </div>
  );
}
