import {
  ChevronDown,
  CircleAlert,
  Info,
  LoaderCircle,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/admin/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { BAD, SPIN } from "@/modules/background-actions/components/list/status";
import type { Season } from "@/modules/catalog/schemas";
import { type Candidate, MIN_CATEGORIES, type Proposal } from "../schemas";
import { capitalize, categoryLabel, pluralForm, shortDay } from "./format";
import { Thumb } from "./ModelParts";
import {
  categoryCount,
  coveredText,
  isReady,
  offersOf,
  partsAfterRemoval,
  pendingRemovals,
  type SlotChange,
  unpublishedParts,
} from "./model";
import ProposalDetails, { type PickerTarget } from "./ProposalDetails";

export const rowId = (key: string) => `bundle-row-${key}`;
export const toggleId = (key: string) => `bundle-toggle-${key}`;

type Failure = { number: number; reason: string };

const Flag = ({
  icon,
  warn = false,
  children,
}: {
  icon?: React.ReactNode;
  warn?: boolean;
  children: React.ReactNode;
}) => (
  <p
    className={cn(
      "flex items-center gap-1.5 [&>svg]:size-3.5 [&>svg]:shrink-0",
      !warn && "text-muted-foreground",
    )}
  >
    {icon}
    <span>{children}</span>
  </p>
);

const Warning = () => <TriangleAlert aria-hidden className="text-accent" />;

/** "Powstaną 2 zestawy, bo…", or which are left of a split model. */
function splitText(proposal: Proposal): string | undefined {
  const { parts, model } = proposal;
  if (parts.length < 2) return undefined;
  const left = unpublishedParts(proposal);
  if (left.length < parts.length)
    return `Do opublikowania: ${left.map((p) => `zestaw ${p.number} z ${parts.length}`).join(", ")}`;
  const sets = pluralForm(parts.length, ["Powstanie", "Powstaną", "Powstanie"]);
  const noun = pluralForm(parts.length, ["zestaw", "zestawy", "zestawów"]);
  const offers = offersOf(model).length;
  return `${sets} ${parts.length} ${noun}, bo model ma ${offers} ${pluralForm(offers, ["ofertę", "oferty", "ofert"])}, a limit to 30`;
}

/** How the reasons of the server say it (`whatIsLeft`). The row does not repeat them. */
const REMOVED = "Automatyczny zestaw Allegro jest już usunięty";

/** The warning that stays while a deleted automatic bundle is not replaced by ours, or nothing. */
function removedText(
  proposal: Proposal,
  failures: Failure[],
): string | undefined {
  const bare = partsAfterRemoval(proposal).filter(
    ({ number }) =>
      !failures.some(
        (failure) =>
          failure.number === number && failure.reason.includes(REMOVED),
      ),
  );
  if (bare.length === 0) return undefined;
  const total = proposal.parts.length;
  if (total === 1)
    return `${REMOVED}, a nowy jeszcze nie powstał. Opublikuj propozycję, żeby model miał zestaw.`;
  const sets = bare
    .map(({ number }) => `zestaw ${number} z ${total}`)
    .join(" i ");
  return `${REMOVED}, a ${sets} jeszcze nie ${bare.length > 1 ? "powstały" : "powstał"}. Opublikuj propozycję, żeby te oferty miały zestaw.`;
}

/** The warnings of the row, under its name. */
function Flags({
  proposal,
  busy,
  failures,
}: {
  proposal: Proposal;
  busy: boolean;
  failures: Failure[];
}) {
  const flags: React.ReactNode[] = [];
  if (busy)
    flags.push(
      <Flag key="busy" icon={<LoaderCircle aria-hidden className={SPIN} />}>
        Publikuję w tle. Propozycję można znów zmienić, gdy publikacja się
        skończy.
      </Flag>,
    );
  else {
    const failed = failures.length > 0;
    // The nightly automation leaves a corrected proposal to its person.
    if (proposal.edited)
      flags.push(
        <Flag key="edited">
          Poprawiono ręcznie · Automat pominie ten model
        </Flag>,
      );
    for (const { number, reason } of failures)
      flags.push(
        <Flag
          key={`failed-${number}`}
          warn
          icon={<CircleAlert aria-hidden className={BAD} />}
        >
          <b className="font-medium">
            {proposal.parts.length > 1
              ? `Ostatnia publikacja zestawu ${number} się nie udała.`
              : "Ostatnia publikacja się nie udała."}
          </b>{" "}
          {reason}
        </Flag>,
      );
    const removed = removedText(proposal, failures);
    if (removed)
      flags.push(
        <Flag key="removed" warn icon={<Warning />}>
          {removed}
        </Flag>,
      );
    if (!isReady(proposal))
      flags.push(
        <Flag key="few" warn icon={<Warning />}>
          Za mało kategorii z sezonu: {categoryCount(proposal)} z{" "}
          {MIN_CATEGORIES}. Dodaj kategorię, żeby opublikować.
        </Flag>,
      );
    const covered = coveredText(proposal);
    if (covered)
      flags.push(
        <Flag key="covered" warn icon={<Warning />}>
          {covered}
        </Flag>,
      );
    // Also after a failed publishing: the bundle is announced until it is deleted.
    if (pendingRemovals(proposal).length > 0)
      flags.push(
        <Flag key="removal" icon={<Trash2 aria-hidden />}>
          Usunie automatyczny zestaw Allegro
        </Flag>,
      );
    const split = splitText(proposal);
    if (split && !failed)
      flags.push(
        <Flag key="split" icon={<Info aria-hidden />}>
          {split}
        </Flag>,
      );
  }
  if (flags.length === 0) return null;
  return (
    <div className="col-start-3 col-end-5 flex flex-wrap gap-x-4 gap-y-2 text-[0.8125rem]">
      {flags}
    </div>
  );
}

export default function ProposalRow({
  proposal,
  candidates,
  season,
  checked,
  busy,
  saving,
  open,
  highlighted,
  failures,
  onCheckedChange,
  onToggle,
  onPick,
  onRemove,
}: {
  proposal: Proposal;
  candidates: ReadonlyMap<string, Candidate>;
  season: Season;
  checked: boolean;
  /** Being published: locked. */
  busy: boolean;
  saving: boolean;
  open: boolean;
  /** Reached by "Popraw propozycję". */
  highlighted: boolean;
  failures: Failure[];
  onCheckedChange: (checked: boolean) => void;
  onToggle: () => void;
  onPick: (target: PickerTarget) => void;
  onRemove: (
    change: Extract<SlotChange, { kind: "remove" }>,
    button: HTMLElement,
  ) => void;
}) {
  const { key, model } = proposal;
  const nameId = `bundle-name-${key}`;
  return (
    <li>
      <article
        id={rowId(key)}
        tabIndex={-1}
        data-proposal={key}
        aria-labelledby={nameId}
        aria-busy={busy || saving}
        className={cn(
          "scroll-mt-20 rounded-xs bg-card outline-none focus-visible:outline-2 focus-visible:outline-ring",
          highlighted && "outline-2 outline-offset-1 outline-ring",
        )}
      >
        <div
          className={cn(
            "grid grid-cols-[1rem_3rem_minmax(0,17rem)_minmax(0,1fr)_2.25rem] items-center gap-x-4 gap-y-2 px-4 py-3",
            busy && "text-muted-foreground",
          )}
        >
          <Checkbox
            checked={checked}
            disabled={busy || !isReady(proposal)}
            onCheckedChange={(value) => onCheckedChange(value === true)}
            aria-label={`Zaznacz ${model.name}`}
          />
          <Thumb url={model.imageUrl} />
          <div className="min-w-0">
            <h2 id={nameId} className="font-medium">
              {model.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {categoryLabel(model.category)}
              {model.listedOn && `, od ${shortDay(model.listedOn)}`}
            </p>
          </div>
          <dl className="m-0 grid min-w-0 grid-cols-4 gap-x-4 gap-y-1 text-sm leading-5">
            {proposal.slots.map((slot) => {
              const names = slot.modelKeys
                .map((modelKey) => candidates.get(modelKey)?.name)
                .filter(Boolean)
                .join(", ");
              return (
                <div
                  key={slot.category.allegroCategoryId}
                  className="min-w-0"
                  title={names}
                >
                  <dt className="truncate text-muted-foreground">
                    {capitalize(slot.category.name)}
                  </dt>
                  <dd className="m-0 truncate">{names}</dd>
                </div>
              );
            })}
          </dl>
          <Button
            id={toggleId(key)}
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            aria-expanded={open && !busy}
            aria-label={`Szczegóły ${model.name}`}
            onClick={onToggle}
          >
            <ChevronDown
              aria-hidden
              className={cn(
                "transition-transform motion-reduce:transition-none",
                open && !busy && "rotate-180",
              )}
            />
          </Button>
          <Flags proposal={proposal} busy={busy} failures={failures} />
        </div>
        {open && !busy && (
          <ProposalDetails
            proposal={proposal}
            candidates={candidates}
            season={season}
            saving={saving}
            onPick={onPick}
            onRemove={onRemove}
          />
        )}
      </article>
    </li>
  );
}
