"use client";

import {
  Check,
  CircleAlert,
  Clock,
  LoaderCircle,
  Minus,
  Search,
  Send,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { repeatedColorNames } from "@/modules/drafts/colors";
import {
  type CardStage,
  DRAFT_STAGES,
  type DraftColor,
  type StageData,
} from "@/modules/drafts/schemas";
import {
  draftPrices,
  findPublishBlockers,
  isFieldDisabled,
  isInheritedStage,
  type PriceChannel,
  STAGE_LABELS,
  type StageField,
  type StageProblem,
  sizesInStock,
  sizesOf,
  stockOf,
} from "@/modules/drafts/stages";
import { DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME } from "@/modules/offers/constants";
import { focusField } from "../card/focusField";
import { modelName } from "../card/summaries";
import { usePublish } from "../result/usePublish";
import PriceField from "./basics/PriceField";
import OfferPreview from "./publish/OfferPreview";
import {
  colorName,
  colorsText,
  countOffers,
  offersText,
  sizesWithoutOffer,
} from "./publish/offerPlan";
import PostponeColor from "./publish/PostponeColor";
import TermSelect from "./publish/TermSelect";
import type { StageProps } from "./types";

const PRICES: Array<[channel: PriceChannel, label: string]> = [
  ["AL1", "Allegro"],
  ["DTC", "Sklep"],
  ["POS", "POS"],
];

const LINK = "cursor-pointer text-left underline underline-offset-4";

/** The last stage: prices, conditions, what will be made and "Wystaw". In a correction only the fields are left. */
export default function PublishStage(props: StageProps<"publish">) {
  const { draft, context, lists, problems, only, disabled, save } = props;
  const router = useRouter();
  const [isPreviewed, setIsPreviewed] = useState(false);
  const { offerSettings } = draft;
  const prices = draftPrices(draft);

  const change = (patch: Partial<StageData<"publish">>) =>
    void save((current) => ({ ...current, ...patch }));
  const setPrice = (channel: PriceChannel, value: number | null) =>
    void save((current) => ({
      ...current,
      prices: {
        ...current.prices,
        [channel]: value === null ? null : value.toFixed(2),
      },
    }));
  const priceError = (channel: PriceChannel) =>
    prices[channel] !== null &&
    problems.some(({ field }) => field === `price:${channel}`)
      ? "Za niska cena, co najmniej 1 zł."
      : undefined;

  const term = (
    field: "shippingRateId" | "returnPolicyId" | "impliedWarrantyId",
    label: string,
    options: Parameters<typeof TermSelect>[0]["options"],
  ) => (
    <TermSelect
      field={field}
      label={label}
      options={options}
      value={offerSettings[field]}
      disabled={isFieldDisabled(props, field)}
      onChange={(value) => change({ [field]: value })}
    />
  );
  const { saleTerms } = lists;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-3 rounded-xs border bg-card p-4">
          <h2 className="font-medium">Ceny</h2>
          <p className="text-sm text-muted-foreground">
            {draft.waitsForDraft
              ? "Podpowiedziane z modelu, z którego odłożono kolor."
              : draft.addsColorTo
                ? "Podpowiedziane z pierwszego wystawienia modelu."
                : "Jedna cena na wszystkie kolory i rozmiary."}
          </p>
          {PRICES.map(([channel, label]) => (
            <PriceField
              key={channel}
              field={`price:${channel}`}
              label={label}
              value={prices[channel] === null ? null : Number(prices[channel])}
              disabled={isFieldDisabled(props, `price:${channel}`)}
              hint={
                channel === "POS" && offerSettings.prices.POS === undefined
                  ? "Z ceny sugerowanej"
                  : undefined
              }
              error={priceError(channel)}
              onChange={(value) => setPrice(channel, value)}
            />
          ))}
        </section>
        <section className="flex flex-col gap-3 rounded-xs border bg-card p-4">
          <h2 className="font-medium">Warunki</h2>
          {!saleTerms && (
            <Alert role="status" className="flex-wrap">
              <span>Allegro nie podało listy warunków.</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => router.refresh()}
              >
                Spróbuj ponownie
              </Button>
            </Alert>
          )}
          {term("shippingRateId", "Dostawa", saleTerms?.shippingRates ?? null)}
          {term("returnPolicyId", "Zwroty", saleTerms?.returnPolicies ?? null)}
          {term(
            "impliedWarrantyId",
            "Reklamacje",
            saleTerms?.impliedWarranties ?? null,
          )}
          <TermSelect
            field="warrantyId"
            label="Gwarancja"
            isOptional
            options={saleTerms?.warranties ?? null}
            value={offerSettings.warrantyId}
            disabled={disabled || (only !== null && only !== "all")}
            onChange={(warrantyId) => change({ warrantyId })}
          />
        </section>
      </div>
      <section className="flex min-w-0 flex-col gap-4 rounded-xs border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">
            {only ? "Oferty modelu" : "Co powstanie"}
          </h2>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsPreviewed(true)}
          >
            <Search aria-hidden /> Podgląd oferty
          </Button>
        </div>
        {!only && <Blockers {...props} />}
        <OfferMatrix {...props} />
        {!only && <PlanNotes {...props} />}
        {!only && (
          <PublishButton
            {...props}
            count={countOffers(draft, sizesOf(context.sizingTable))}
          />
        )}
      </section>
      {isPreviewed && (
        <OfferPreview {...props} onClose={() => setIsPreviewed(false)} />
      )}
    </div>
  );
}

/** What stops "Wystaw", each with a way to its field (K26). */
function Blockers({ draft, context, openStage }: StageProps<"publish">) {
  const blockers = findPublishBlockers(draft, context);
  const repeated = repeatedColorNames(draft.colors);
  const stages = DRAFT_STAGES.flatMap((stage) => {
    const found = blockers.filter((blocker) => blocker.stage === stage);
    return found.length > 0 ? [{ stage, found }] : [];
  });
  // The ones about the whole stage have their own sentences here.
  const fields = blockers.filter(
    ({ stage, field }) => stage === "publish" && field !== "publish",
  );

  return (
    <>
      {draft.waitsForDraft && (
        <Alert className="flex-wrap">
          <Clock aria-hidden />
          <span className="min-w-0 flex-1 basis-60">
            Ten kolor można wystawić dopiero po wystawieniu modelu{" "}
            {modelName(draft)}.
          </span>
          <Button asChild size="sm" variant="outline">
            <Link href={`/admin-panel/drafts/${draft.waitsForDraft}`}>
              Otwórz model
            </Link>
          </Button>
        </Alert>
      )}
      {stages.length + fields.length + repeated.length > 0 && (
        <Alert className="items-start">
          <TriangleAlert aria-hidden />
          <div className="flex flex-col items-start gap-1">
            <b>Do uzupełnienia</b>
            {stages.map(({ stage, found }) => (
              <button
                key={stage}
                type="button"
                className={LINK}
                onClick={() =>
                  openStage(
                    stage,
                    found[0].field === "publish" ? undefined : found[0].field,
                  )
                }
              >
                {STAGE_LABELS[stage]}: {summaryOf(found)}
              </button>
            ))}
            {fields.map(({ field, message }) => (
              <button
                key={field}
                type="button"
                className={LINK}
                onClick={() => openField(field, openStage)}
              >
                {message}
              </button>
            ))}
            {repeated.map((name) => (
              <span key={name}>
                Dwa kolory mają tę samą nazwę: {name}. Popraw je przyciskiem
                „Zmień”.
              </span>
            ))}
          </div>
        </Alert>
      )}
    </>
  );
}

const SHOWN_MESSAGES = 2;

function summaryOf(found: StageProblem[]): string {
  if (found[0].field === "publish") return "kliknij „Gotowe”";
  const rest = found.length - SHOWN_MESSAGES;
  const shown = found
    .slice(0, SHOWN_MESSAGES)
    .map(({ message }) => message)
    .join(", ");
  return rest > 0 ? `${shown} i ${rest} więcej` : shown;
}

/** The table is chosen and corrected in Dane podstawowe, every other field is on this stage. */
function openField(
  field: StageField,
  openStage: (stage: CardStage, field?: StageField) => void,
) {
  if (field === "sizingTableId") openStage("basics", field);
  else focusField(field);
}

function OfferMatrix(props: StageProps<"publish">) {
  const { draft, context } = props;
  const sizes = sizesOf(context.sizingTable);
  if (sizes.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Tabela pojawi się po wybraniu rozmiarów.
      </p>
    );
  return (
    <div className="overflow-x-auto">
      <table className="text-sm">
        <thead>
          <tr>
            <th className="pr-4 pb-1 text-left font-medium">Kolor</th>
            {sizes.map((size) => (
              <th key={size} className="px-2 pb-1 font-medium">
                {size}
              </th>
            ))}
            <td />
          </tr>
        </thead>
        <tbody>
          {draft.colors.map((color) => (
            <tr key={color.id} className="border-t">
              <th className="py-1 pr-4 text-left font-normal">
                {colorName(color)}
              </th>
              {sizes.map((size) => (
                <td key={size} className="px-2 py-1">
                  <OfferMark pairs={stockOf(draft, color)[size] ?? null} />
                </td>
              ))}
              <td className="py-1 pl-2">
                <PostponeColor {...props} color={color} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OfferMark({ pairs }: { pairs: number | null }) {
  const [Icon, text, tone] =
    pairs === null
      ? ([Clock, "brak liczby par", "text-muted-foreground"] as const)
      : pairs === 0
        ? ([Minus, "bez oferty, stan 0", "text-muted-foreground"] as const)
        : ([Check, "powstanie oferta", "text-success"] as const);
  return (
    <span title={text} className="flex justify-center">
      <Icon aria-hidden className={`size-4 ${tone}`} />
      <span className="sr-only">{text}</span>
    </span>
  );
}

/** Sizes and colors without an offer, the producer and the number of what will be made. */
function PlanNotes({
  draft,
  context,
  lists,
  openStage,
}: StageProps<"publish">) {
  const sizes = sizesOf(context.sizingTable);
  const count = countOffers(draft, sizes);
  const isZero = (color: DraftColor) =>
    sizes.every((size) => stockOf(draft, color)[size] === 0);
  const empty = draft.colors.filter(isZero).map(colorName);
  const without = sizesWithoutOffer(draft, sizes);
  const { responsibleProducer, offerSettings } = draft;
  const isProducerGone =
    responsibleProducer &&
    lists.producers &&
    !lists.producers.some(({ name }) => name === responsibleProducer.trim());
  const withOffer = draft.colors.filter(
    (color) => sizesInStock(draft, color, sizes).length > 0,
  );

  return (
    <>
      {sizes.length > 0 && empty.length === draft.colors.length ? (
        <Alert variant="destructive" className="flex-wrap">
          <CircleAlert aria-hidden />
          <span className="min-w-0 flex-1 basis-60">
            Wszystkie rozmiary mają stan 0. Żeby wystawić model, wpisz co
            najmniej jedną parę.
          </span>
          <button
            type="button"
            className={LINK}
            onClick={() => openStage("basics")}
          >
            Dane podstawowe
          </button>
        </Alert>
      ) : (
        <>
          {without && (
            <p className="text-sm">
              Bez oferty na Allegro (stan 0): {without}.
            </p>
          )}
          {sizes.length > 0 && empty.length > 0 && (
            <Alert>
              <TriangleAlert aria-hidden />
              {empty.length > 1
                ? `Kolory ${empty.join(", ")} mają same zera. Zapiszą się z modelem, ale nie będzie ich na Allegro ani na liście w sklepie.`
                : `Kolor ${empty[0]} ma same zera. Zapisze się z modelem, ale nie będzie go na Allegro ani na liście w sklepie.`}
            </Alert>
          )}
        </>
      )}
      {isProducerGone && (
        <Alert className="flex-wrap">
          <TriangleAlert aria-hidden />
          <span className="min-w-0 flex-1 basis-60">
            Producenta „{responsibleProducer}” nie ma już na koncie Allegro.
            Oferty dostaną „{DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME}”.
          </span>
          {!isInheritedStage(draft, "parameters") && (
            <button
              type="button"
              className={LINK}
              onClick={() => openStage("parameters", "responsibleProducer")}
            >
              Zmień w Parametrach
            </button>
          )}
        </Alert>
      )}
      <p className="text-sm text-muted-foreground">
        Allegro: {offersText(count)}
        {withOffer.length < draft.colors.length &&
          withOffer.length > 0 &&
          ` (${colorsText(withOffer.length)})`}
        . Sklep{offerSettings.addToMerchantCenter && " i Merchant Center"}:{" "}
        {colorsText(draft.colors.length)}, wszystkie rozmiary.
        {!offerSettings.addToMerchantCenter && (
          <>
            {" "}
            Bez Merchant Center (
            <button
              type="button"
              className={LINK}
              onClick={() => openStage("titles")}
            >
              zmień w Tytule
            </button>
            ).
          </>
        )}
      </p>
    </>
  );
}

function PublishButton({
  draft,
  context,
  disabled,
  run,
  actions,
  count,
}: StageProps<"publish"> & { count: number }) {
  const { publish, isPublishing } = usePublish({
    draftId: draft.id,
    run,
    publishDraft: actions.publishDraft,
  });
  const isReady = findPublishBlockers(draft, context).length === 0;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        size="lg"
        variant="important"
        disabled={disabled || !isReady}
        aria-disabled={isPublishing}
        onClick={publish}
      >
        {isPublishing ? (
          <LoaderCircle aria-hidden className="animate-spin" />
        ) : (
          <Send aria-hidden />
        )}
        {count > 0 ? `Wystaw ${publishText(count)}` : "Wystaw"}
      </Button>
      <span role="status" className="text-sm text-muted-foreground">
        {isPublishing && "Przygotowuję zdjęcia i oferty. To może potrwać."}
      </span>
    </div>
  );
}

/** "Wystaw 1 ofertę". The other forms are the same as in `offersText`. */
const publishText = (count: number) =>
  count === 1 ? "1 ofertę" : offersText(count);
