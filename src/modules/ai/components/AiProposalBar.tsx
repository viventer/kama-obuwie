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
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { AiProposalControls } from "@/modules/ai/hooks/useAiProposal";
import type { AiVersionView } from "@/server/ai/types";
import {
  acceptedText,
  activeLimit,
  budgetNote,
  costText,
  ERROR_TEXT,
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
  children,
}: AiProposalBarProps): ReactNode {
  const { state, selected } = proposal;
  const busy = state === "GENERATING" || state === "FIXING";
  const content = selected && children ? children(selected, { busy }) : null;
  const hasContent =
    content !== null && content !== undefined && content !== false;

  return (
    <div data-slot="ai-proposal-bar" className="flex flex-col gap-2">
      {hasContent && (
        // Greyed out and out of reach while a new version is made, so the old one cannot be accepted.
        <div inert={busy} aria-busy={busy} className={cn(busy && "opacity-50")}>
          {content}
        </div>
      )}
      <Controls proposal={proposal} label={label} costUsd={costUsd} />
      <ReadyAnnouncement state={state} />
    </div>
  );
}

/** Says "Propozycja jest gotowa." to a screen reader when a generation ends, because the new version shows by itself. */
function ReadyAnnouncement({ state }: { state: AiProposalControls["state"] }) {
  const wasBusy = useRef(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (state === "GENERATING" || state === "FIXING") {
      wasBusy.current = true;
      setReady(false);
    } else if (wasBusy.current) {
      wasBusy.current = false;
      setReady(state === "PROPOSAL");
    }
  }, [state]);
  return (
    <div className="sr-only" aria-live="polite">
      {ready ? READY_TEXT : ""}
    </div>
  );
}

function Controls({
  proposal,
  label,
  costUsd,
}: Pick<AiProposalBarProps, "proposal" | "label" | "costUsd">) {
  const { state, limits, pending, accepted, selected } = proposal;

  if (state === "GENERATING" || state === "FIXING") {
    return (
      <p
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <LoaderCircle className="animate-spin" aria-hidden />
        {state === "FIXING"
          ? fixingText(proposal.instruction)
          : GENERATING_TEXT}
      </p>
    );
  }

  const limit = activeLimit(limits);
  if (limit) {
    return (
      <div className="flex flex-col gap-2">
        <Notice
          kind="warn"
          icon={<Clock aria-hidden />}
          actions={<VersionSwitcher proposal={proposal} />}
        >
          {limitMessage(limit, limits)}
        </Notice>
      </div>
    );
  }

  const note = budgetNote(limits);
  const cost =
    costUsd === undefined ? null : (
      <span className="text-xs text-muted-foreground">{costText(costUsd)}</span>
    );
  const regenerate = (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={proposal.regenerate}
      >
        <RefreshCw aria-hidden />
        Generuj ponownie
      </Button>
      {cost}
    </>
  );

  let row: ReactNode;
  if (state === "ERROR") {
    row = (
      <Notice
        kind="error"
        icon={<CircleAlert aria-hidden />}
        actions={
          <>
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={proposal.generate}
            >
              <RefreshCw aria-hidden />
              Spróbuj ponownie
            </Button>
            {cost}
            <VersionSwitcher proposal={proposal} />
          </>
        }
      >
        {ERROR_TEXT}
      </Notice>
    );
  } else if (state === "ACCEPTED" && accepted) {
    row = (
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm">
          <Check className="size-4 text-success" aria-hidden />
          {acceptedText(accepted)}
        </span>
        {regenerate}
        <VersionSwitcher proposal={proposal} />
      </div>
    );
  } else if (state === "PROPOSAL") {
    row = (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <FixRow proposal={proposal} />
          {regenerate}
          <VersionSwitcher proposal={proposal} />
        </div>
        {selected?.instruction && (
          <p className="text-xs text-muted-foreground">
            Poprawka: „{selected.instruction}”
          </p>
        )}
      </>
    );
  } else {
    row = (
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={proposal.generate}
        >
          <Sparkles aria-hidden />
          {label}
        </Button>
        {cost}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {row}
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
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-xs border border-l-[3px] px-3 py-2.5 text-sm [&_svg:not([class*='size-'])]:size-4",
        noticeBorder[kind],
      )}
    >
      {icon}
      <span className="min-w-64 grow">{children}</span>
      {actions}
    </div>
  );
}

/** "Co poprawić?" with "Popraw". Enter sends. The text stays after a failed call and goes with the row otherwise. */
function FixRow({ proposal }: { proposal: AiProposalControls }) {
  const [text, setText] = useState("");
  const canSend = text.trim() !== "" && !proposal.pending;
  const send = () => {
    if (canSend) proposal.fix(text.trim());
  };
  return (
    <>
      <Input
        value={text}
        maxLength={500}
        placeholder="Co poprawić?"
        aria-label="Co poprawić w propozycji"
        enterKeyHint="send"
        disabled={proposal.pending}
        className="h-8 min-w-48 flex-1 text-sm md:text-sm"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // Enter that only confirms an IME composition is not a send.
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            send();
          }
        }}
      />
      <Button type="button" size="sm" disabled={!canSend} onClick={send}>
        <WandSparkles aria-hidden />
        Popraw
      </Button>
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
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label="Poprzednia wersja"
        disabled={!previous}
        onClick={() => previous && proposal.select(previous.n)}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <span className="text-sm tabular-nums">
        Wersja {index + 1} z {versions.length}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label="Następna wersja"
        disabled={!next}
        onClick={() => next && proposal.select(next.n)}
      >
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}
