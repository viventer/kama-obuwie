import { CircleAlert, Lock, Pencil, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { variantName } from "@/modules/drafts/colors";
import type { ReadOnlyReason } from "@/modules/drafts/hooks/useDraftCard";
import { changedParameters } from "@/modules/drafts/parameters";
import {
  PUBLICATION_REFUSALS,
  publicationState,
} from "@/modules/drafts/publicationState";
import type { SaveStatus } from "@/modules/drafts/saveQueue";
import type { CardStage, ProductDraftWithId } from "@/modules/drafts/schemas";
import { type FixScope, isInheritedStage } from "@/modules/drafts/stages";
import type { DraftCardData } from "@/modules/drafts/types";
import { fixedThing, isShared, refusalOf } from "../result/fixScope";

/** What a person has to know before working on the stage. Texts as in the mockup. */
export default function StageBanners({
  draft,
  stage,
  status,
  readOnly,
  lock,
  publication,
  only,
  isResult,
  onShowResult,
}: {
  draft: ProductDraftWithId;
  stage: CardStage;
  status: SaveStatus;
  readOnly: ReadOnlyReason | null;
  lock: DraftCardData["lock"];
  publication: DraftCardData["publication"];
  only: FixScope | null;
  /** The result stands under the banners and says the same. */
  isResult: boolean;
  onShowResult: (() => void) | null;
}) {
  const toCheck = (stage !== "publish" && draft.colorsToCheck[stage]) || [];
  const names = draft.colors
    .filter(({ id }) => toCheck.includes(id))
    .map(variantName)
    .join(", ");
  const changed =
    stage === "description" && !isInheritedStage(draft, stage)
      ? changedParameters(draft.descriptionBasis, draft.parameters)
      : [];

  const toResult = onShowResult && (
    <Button size="sm" variant="outline" onClick={onShowResult}>
      Zobacz wynik
    </Button>
  );

  return (
    <>
      {status.kind === "conflict" && (
        <Banner icon={<CircleAlert aria-hidden />} variant="destructive">
          <span role="alert">{status.message}</span>
          <Button size="sm" onClick={() => window.location.reload()}>
            Odśwież
          </Button>
        </Banner>
      )}
      {readOnly === "locked" && lock?.kind === "other" && (
        <Banner icon={<Lock aria-hidden />}>
          {lock.person.name} edytuje ten model. Będzie można go zmieniać, gdy
          zamknie kartę albo po 10 minutach bez zmian.
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.location.reload()}
          >
            Odśwież
          </Button>
        </Banner>
      )}
      {readOnly === "publishing" && !isResult && (
        <Banner icon={<Lock aria-hidden />}>
          {PUBLICATION_REFUSALS.publishing}
          {toResult}
        </Banner>
      )}
      {readOnly === "published" && !only && !isResult && (
        <Banner icon={<Lock aria-hidden />}>
          <span>
            {PUBLICATION_REFUSALS.published} Błędne pole otworzysz przyciskiem
            „Popraw” w wyniku publikacji.
          </span>
          {toResult}
        </Banner>
      )}
      {readOnly === "uncertain" && !only && !isResult && (
        <Banner icon={<Lock aria-hidden />}>
          {PUBLICATION_REFUSALS.uncertain}
          {toResult}
        </Banner>
      )}
      {!readOnly && publication && !only && !isResult && (
        <Banner icon={<CircleAlert aria-hidden />} variant="destructive">
          Ostatnia publikacja się nie udała i nic nie powstało. Możesz zmienić
          wszystko.
          {toResult}
        </Banner>
      )}
      {only && publication && readOnly !== "locked" && (
        <FixBanner draft={draft} publication={publication} only={only} />
      )}
      {isInheritedStage(draft, stage) && (
        <Banner icon={<Lock aria-hidden />}>
          Przejęte z modelu i zablokowane. Nowy kolor musi mieć te same dane co
          pozostałe.
        </Banner>
      )}
      {names && (
        <Banner icon={<TriangleAlert aria-hidden />}>
          {checkText(stage, names, draft.basics.stockPerColor)}
        </Banner>
      )}
      {changed.length > 0 && (
        <Banner icon={<TriangleAlert aria-hidden />}>
          <span>
            Po napisaniu opisu zmieniono:{" "}
            {changed
              .map(({ name, from, to }) => `${name} (${from} → ${to})`)
              .join(", ")}
            . Teksty się nie zmieniły. Sprawdź specyfikację i pozostałe teksty,
            potem kliknij „Gotowe”.
          </span>
        </Banner>
      )}
    </>
  );
}

function FixBanner({
  draft,
  publication,
  only,
}: {
  draft: ProductDraftWithId;
  publication: NonNullable<DraftCardData["publication"]>;
  only: FixScope;
}) {
  const reason = refusalOf(only, { draft, publication });
  const { publishedOffers } = publication;
  // "all" of a refusal that names no field, and of a model without any offer.
  const isOpen = publicationState(publication) === null;
  return (
    <Banner icon={<Pencil aria-hidden />}>
      <span>
        {reason && <span className="block">{reason}</span>}
        {isOpen
          ? "Nic jeszcze nie powstało, więc możesz zmienić wszystko."
          : `Popraw ${fixedThing(only, draft)}. ${only === "all" ? "Część ofert już działa, więc zmieniaj tylko to, co trzeba." : "Reszta jest zablokowana, bo część ofert już działa."}`}
        {publishedOffers > 0 &&
          isShared(only) &&
          ` Zmiana trafi też do ofert, które już działają (${publishedOffers}).`}
      </span>
    </Banner>
  );
}

function checkText(
  stage: CardStage,
  names: string,
  stockPerColor: boolean,
): string {
  if (stage === "photos")
    return `Dołączono nowe zdjęcia (${names}). Sprawdź je i kliknij „Gotowe” jeszcze raz.`;
  if (stage === "titles")
    return `Dołączono kolor ${names}. Uzupełnij jego tytuł i kliknij „Gotowe” jeszcze raz.`;
  return stockPerColor
    ? `Dołączono kolor ${names}. Wpisz jego liczby par i kliknij „Gotowe” jeszcze raz.`
    : `Kolor ${names} przejął wspólne liczby par. Sprawdź, czy się zgadzają, albo rozdziel dostępność na kolory. Potem kliknij „Gotowe”.`;
}

function Banner({
  icon,
  variant,
  children,
}: {
  icon: ReactNode;
  variant?: "destructive";
  children: ReactNode;
}) {
  return (
    <Alert variant={variant}>
      {icon}
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </Alert>
  );
}
