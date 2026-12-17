import { CircleAlert, Clock, RefreshCw, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/admin/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import type { PromotionView } from "@/modules/promotions/schemas";
import { daysLabel, momentLabel } from "./format";

/** The text with a full stop at the end, unless it already ends with one. */
const sentence = (text: string): string =>
  /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;

/** The text of "Dane są sprzed …": 1 dnia, 3 dni. */
const ago = (days: number): string => (days === 1 ? "1 dnia" : daysLabel(days));

/** Messages above the list about the data: old, last refresh failed, no billing, categories without a season. */
export default function Notices({ view }: { view: PromotionView }) {
  const { data, refresh, warnings } = view;
  return (
    <>
      {refresh.status === "failed" && data && (
        <Alert variant="destructive" role="alert" className="mb-4">
          <CircleAlert aria-hidden="true" />
          <div>
            <b className="font-medium">
              Nie udało się odświeżyć danych z Allegro.
            </b>
            <br />
            {sentence(refresh.reason)} Widać poprzednie dane z{" "}
            {momentLabel(data.fetchedAt)}.
          </div>
        </Alert>
      )}
      {data && data.ageDays >= 1 && (
        <Alert role="status" className="mb-4">
          <Clock aria-hidden="true" />
          <div>
            <b className="font-medium">Dane są sprzed {ago(data.ageDays)}.</b>{" "}
            Statystyki i trwające wyróżnienia mogły się zmienić.
          </div>
        </Alert>
      )}
      {data && !warnings.billingAccess && (
        <Alert role="status" className="mb-4">
          <TriangleAlert aria-hidden="true" />
          <div>
            <b className="font-medium">Brak dostępu do rozliczeń Allegro.</b>{" "}
            Nie znamy dat ani sprzedaży wyróżnień sprzed panelu, więc ich efekt
            nie liczy się do ocen.
          </div>
        </Alert>
      )}
      {data && warnings.categoriesWithoutSeason.length > 0 && (
        <Alert role="status" className="mb-4">
          <TriangleAlert aria-hidden="true" />
          <div>
            <b className="font-medium">
              Kategorie bez sezonu:{" "}
              {warnings.categoriesWithoutSeason.join(", ")}.
            </b>{" "}
            Liczymy je jak przeciętny miesiąc.
          </div>
        </Alert>
      )}
    </>
  );
}

function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border px-4 py-10 text-center">
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

/** A box with a title and a line under it. */
export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Empty title={title}>
      <p className="text-sm text-muted-foreground">{description}</p>
    </Empty>
  );
}

/** The first read of the data is running: nothing to show yet. */
export function LoadingState() {
  return (
    <div aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="mt-2 h-28 rounded-xs" />
      ))}
    </div>
  );
}

/** No data, and the last try to read it failed. The list is not shown, because it would be incomplete. */
export function FailedFirstState({
  reason,
  onRetry,
}: {
  reason: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="border px-4 py-10 text-center">
      <div className="flex flex-col items-center gap-2">
        <CircleAlert aria-hidden="true" className="size-8 text-destructive" />
        <p className="font-medium">Nie udało się pobrać danych z Allegro</p>
        <p className="text-sm text-muted-foreground">
          Nie pokazujemy listy, bo byłaby niepełna.
        </p>
        <p className="text-sm text-muted-foreground">{reason}</p>
        <Button type="button" onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
          Spróbuj ponownie
        </Button>
      </div>
    </div>
  );
}

/** The very first visit: the data was never read. */
export function NoDataState({ onRefresh }: { onRefresh: () => void }) {
  return (
    <Empty title="Nie ma jeszcze danych z Allegro">
      <div className="mt-2 flex flex-col items-center gap-3">
        <p className="text-sm text-muted-foreground">
          Pobierz oferty, żeby zobaczyć statystyki i propozycje.
        </p>
        <Button type="button" onClick={onRefresh}>
          <RefreshCw aria-hidden="true" />
          Pobierz dane
        </Button>
      </div>
    </Empty>
  );
}
