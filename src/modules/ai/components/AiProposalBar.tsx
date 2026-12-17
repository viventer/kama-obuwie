"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { activeLimit } from "@/modules/ai/hooks/proposalState";
import type { AiProposalControls } from "@/modules/ai/hooks/useAiProposal";
import type { AiLimitScope, AiVersionView } from "@/server/ai/types";
import {
  acceptedText,
  budgetNote,
  costText,
  errorText,
  fixingText,
  GENERATING_TEXT,
  limitMessage,
  READY_TEXT,
} from "./barText";

export type AiProposalBarProps = {
  /** From `useAiProposal`. */
  proposal: AiProposalControls;
  /** The first action, e.g. "Zaproponuj tytuły". */
  label: string;
  /** Shown next to the action as "ok. 0,08 USD" (F5). From `estimateCost` on the server. */
  costUsd?: number;
  /**
   * The data for a new generation is missing (F5: "Generuj" is off). "Popraw" stays, because it uses the data of the
   * version. The feature says what is missing next to the bar.
   */
  generateOff?: boolean;
  /**
   * The content of the feature for the shown version, with its accept button. `busy`: a new version is being made, so
   * the old one is greyed out and cannot be accepted.
   */
  children?: (version: AiVersionView, options: { busy: boolean }) => ReactNode;
};

/** The AI bar of a field (spec §4). It draws no proposal and no accept button of its own. */
export default function AiProposalBar({
  proposal,
  label,
  costUsd,
  generateOff = false,
  children,
}: AiProposalBarProps): ReactNode {
  const { state, selected, limits, versions } = proposal;
  const busy = state === "GENERATING" || state === "FIXING";
  const limit = busy ? null : activeLimit(limits, proposal.media);
  const content = selected && children ? children(selected, { busy }) : null;
  const hasContent =
    content !== null && content !== undefined && content !== false;

  // "Co poprawić?" lives here and not in the row, which is gone while a version is made and when a limit stops it. It
  // goes only when the version with this instruction arrives, so a failed or refused call keeps what was typed.
  const [text, setText] = useState("");
  const sent = useRef<{ instruction: string; after: number } | null>(null);
  const fix = (instruction: string) => {
    sent.current = {
      instruction,
      after: versions.reduce((newest, { n }) => Math.max(newest, n), 0),
    };
    proposal.fix(instruction);
  };
  useEffect(() => {
    const asked = sent.current;
    if (!asked) return;
    const arrived = versions.some(
      ({ n, instruction }) =>
        n > asked.after && instruction === asked.instruction,
    );
    if (!arrived) return;
    sent.current = null;
    setText((current) => (current.trim() === asked.instruction ? "" : current));
  }, [versions]);

  // When what had the focus goes away (the row is replaced by "Przygotowuję…"), the focus must not fall on the page.
  const root = useRef<HTMLDivElement>(null);
  const hadFocus = useRef(false);
  // Read while rendering, before this render changes the DOM.
  hadFocus.current = root.current?.contains(document.activeElement) ?? false;
  useLayoutEffect(() => {
    const element = root.current;
    if (!hadFocus.current || !element) return;
    if (element.contains(document.activeElement)) return;
    const target =
      element.querySelector<HTMLElement>("[data-ai-focus]") ?? element;
    target.focus({ preventScroll: true });
  });

  return (
    <div
      ref={root}
      tabIndex={-1}
      data-slot="ai-proposal-bar"
      className="flex flex-col gap-2 outline-none"
    >
      {hasContent && (
        // Greyed out and out of reach while a new version is made, so the old one cannot be accepted.
        <div inert={busy} aria-busy={busy} className={cn(busy && "opacity-50")}>
          {content}
        </div>
      )}
      <Controls
        proposal={proposal}
        label={label}
        costUsd={costUsd}
        generateOff={generateOff}
        limit={limit}
        text={text}
        onText={setText}
        onFix={fix}
      />
      <Announcement proposal={proposal} limit={limit} />
    </div>
  );
}

/**
 * The one place a screen reader hears what changes by itself: that a version is being made, the end of it, an acceptance,
 * an error and a limit. It stays in the tree, because a region that appears with its text is not always read.
 */
function Announcement({
  proposal,
  limit,
}: {
  proposal: AiProposalControls;
  limit: AiLimitScope | null;
}) {
  const { state, limits } = proposal;
  const wasBusy = useRef(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (state === "GENERATING" || state === "FIXING") {
      wasBusy.current = true;
      setReady(false);
    } else if (wasBusy.current) {
      wasBusy.current = false;
      setReady(state === "PROPOSAL");
    } else if (state === "ACCEPTED") {
      setReady(false);
    }
  }, [state]);

  const text =
    state === "GENERATING"
      ? GENERATING_TEXT
      : state === "FIXING"
        ? fixingText(proposal.instruction)
        : limit
          ? limitMessage(limit, limits, proposal.media)
          : state === "ERROR"
            ? errorText(proposal.media)
            : state === "ACCEPTED" && proposal.accepted
              ? acceptedText(proposal.accepted)
              : ready
                ? READY_TEXT
                : "";
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic>
      {text}
    </div>
  );
}

/**
 * A button that is off the way a focused one can be: `aria-disabled` keeps the focus where it is, `disabled` would let
 * it fall on the page.
 */
function ActionButton({
  off,
  onClick,
  className,
  ...props
}: ComponentProps<typeof Button> & { off: boolean }) {
  return (
    <Button
      type="button"
      aria-disabled={off || undefined}
      className={cn(off && "pointer-events-none opacity-50", className)}
      onClick={off ? undefined : onClick}
      {...props}
    />
  );
}

function Controls({
  proposal,
  label,
  costUsd,
  limit,
  text,
  onText,
  onFix,
  generateOff,
}: Pick<AiProposalBarProps, "proposal" | "label" | "costUsd"> & {
  generateOff: boolean;
  limit: AiLimitScope | null;
  text: string;
  onText(text: string): void;
  onFix(instruction: string): void;
}) {
  const { state, limits, pending, accepted, selected } = proposal;
  const generateBlocked = pending || generateOff;

  if (state === "GENERATING" || state === "FIXING") {
    return (
      // The announcement is in `Announcement`; this is for the eyes, and where the focus goes when the row is gone.
      <p
        data-ai-focus
        tabIndex={-1}
        className="flex items-center gap-2 text-sm text-muted-foreground outline-none"
      >
        <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden />
        {state === "FIXING"
          ? fixingText(proposal.instruction)
          : GENERATING_TEXT}
      </p>
    );
  }

  if (limit) {
    return (
      <Notice
        kind="warn"
        icon={<Clock aria-hidden />}
        actions={<VersionSwitcher proposal={proposal} />}
      >
        {limitMessage(limit, limits, proposal.media)}
      </Notice>
    );
  }

  const note = budgetNote(limits, proposal.media);
  const cost =
    costUsd === undefined ? null : (
      <span className="text-xs text-muted-foreground">{costText(costUsd)}</span>
    );
  const regenerate = (
    <>
      <ActionButton
        size="sm"
        variant="ghost"
        off={generateBlocked}
        onClick={proposal.regenerate}
      >
        <RefreshCw aria-hidden />
        Generuj ponownie
      </ActionButton>
      {cost}
    </>
  );

  if (state === "ERROR") {
    return (
      <div className="flex flex-col gap-2">
        <Notice
          kind="error"
          icon={<CircleAlert aria-hidden />}
          actions={
            <>
              <ActionButton
                size="sm"
                off={generateBlocked}
                onClick={proposal.generate}
              >
                <RefreshCw aria-hidden />
                Spróbuj ponownie
              </ActionButton>
              {cost}
              <VersionSwitcher proposal={proposal} />
            </>
          }
        >
          {errorText(proposal.media)}
        </Notice>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
    );
  }

  // One row for NONE, PROPOSAL and ACCEPTED, with the switcher always in the same place: the arrows move between
  // PROPOSAL and ACCEPTED, and a button that is rebuilt loses the focus.
  let left: ReactNode;
  if (state === "ACCEPTED" && accepted) {
    left = (
      <>
        <span className="inline-flex items-center gap-1.5 text-sm">
          <Check className="size-4 text-success" aria-hidden />
          {acceptedText(accepted)}
        </span>
        {regenerate}
      </>
    );
  } else if (state === "PROPOSAL") {
    left = (
      <>
        <FixRow proposal={proposal} text={text} onText={onText} onFix={onFix} />
        {regenerate}
      </>
    );
  } else {
    left = (
      <>
        <ActionButton
          size="sm"
          off={generateBlocked}
          onClick={proposal.generate}
        >
          <Sparkles aria-hidden />
          {label}
        </ActionButton>
        {cost}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="contents">{left}</div>
        <VersionSwitcher proposal={proposal} />
      </div>
      {state === "PROPOSAL" && selected?.instruction && (
        <p className="text-xs text-muted-foreground">
          Poprawka: „{selected.instruction}”
        </p>
      )}
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

const noticeBorder = {
  warn: "border-l-accent",
  error: "border-l-destructive",
} as const;

/** The notice of the mockup: a frame with a coloured left edge, the text and the actions in one wrapping row. */
function Notice({
  kind,
  icon,
  actions,
  children,
}: {
  kind: keyof typeof noticeBorder;
  icon: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-xs border border-l-[3px] px-3 py-2.5 text-sm [&_svg:not([class*='size-'])]:size-4",
        noticeBorder[kind],
      )}
    >
      {icon}
      <span className="min-w-0 grow basis-64">{children}</span>
      {actions}
    </div>
  );
}

/** "Co poprawić?" with "Popraw". Enter sends. While the call is on its way the field is read-only, so it keeps the focus. */
function FixRow({
  proposal,
  text,
  onText,
  onFix,
}: {
  proposal: AiProposalControls;
  text: string;
  onText(text: string): void;
  onFix(instruction: string): void;
}) {
  const canSend = text.trim() !== "" && !proposal.pending;
  const send = () => {
    if (canSend) onFix(text.trim());
  };
  return (
    <>
      <Input
        value={text}
        maxLength={500}
        readOnly={proposal.pending}
        placeholder="Co poprawić?"
        aria-label="Co poprawić w propozycji"
        enterKeyHint="send"
        className="h-8 min-w-48 flex-1 text-sm md:text-sm"
        onChange={(event) => onText(event.target.value)}
        onKeyDown={(event) => {
          // Enter that only confirms an IME composition is not a send.
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            send();
          }
        }}
      />
      <ActionButton size="sm" off={!canSend} onClick={send}>
        <WandSparkles aria-hidden />
        Popraw
      </ActionButton>
    </>
  );
}

/** "‹ Wersja 2 z 3 ›". The number is the place on the list, because `n` does not start from 1 again after old ones go. */
function VersionSwitcher({ proposal }: { proposal: AiProposalControls }) {
  const { versions, selected } = proposal;
  if (versions.length < 2 || !selected) return null;
  const index = versions.findIndex((version) => version.n === selected.n);
  const previous = versions[index - 1];
  const next = versions[index + 1];
  return (
    <div className="ml-auto inline-flex items-center gap-1">
      <ActionButton
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label="Poprzednia wersja"
        off={!previous}
        onClick={() => previous && proposal.select(previous.n)}
      >
        <ChevronLeft aria-hidden />
      </ActionButton>
      <span className="text-sm tabular-nums">
        Wersja {index + 1} z {versions.length}
      </span>
      <ActionButton
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label="Następna wersja"
        off={!next}
        onClick={() => next && proposal.select(next.n)}
      >
        <ChevronRight aria-hidden />
      </ActionButton>
    </div>
  );
}
