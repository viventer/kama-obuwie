import { Activity, CloudOff, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const Centered = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 border px-4 py-16 text-center">
    {children}
  </div>
);

export function LoadingState() {
  return (
    <div role="status">
      <span className="sr-only">Wczytywanie akcji</span>
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 border px-3.5 py-5 not-first:border-t-0"
        >
          <Skeleton className="size-5" />
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="ml-auto h-5 w-44" />
        </div>
      ))}
    </div>
  );
}

export function ReadErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <Centered>
        <CloudOff className="size-10 text-muted-foreground" aria-hidden />
        <p className="font-medium">Nie udało się odczytać stanu akcji.</p>
        <p className="text-sm text-muted-foreground">
          Same akcje działają dalej.
        </p>
        <Button type="button" variant="important" onClick={onRetry}>
          <RefreshCw aria-hidden />
          Spróbuj ponownie
        </Button>
      </Centered>
    </div>
  );
}

/** A read failed while the list is on the screen: the list stays, so no window or row is lost. */
export function StaleBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="mb-4 flex items-center gap-3 border border-destructive px-3.5 py-2 text-sm"
    >
      <CloudOff className="size-4 shrink-0" aria-hidden />
      <p className="grow">
        Nie udało się odczytać stanu akcji. Same akcje działają dalej.
      </p>
      <Button type="button" size="sm" variant="outline" onClick={onRetry}>
        Spróbuj ponownie
      </Button>
    </div>
  );
}

export function EmptyState() {
  return (
    <Centered>
      <Activity className="size-10 text-muted-foreground" aria-hidden />
      <p className="font-medium">Nic nie działa w tle.</p>
      <p className="text-sm text-muted-foreground">
        Akcje z ostatnich 7 dni pojawią się tutaj.
      </p>
    </Centered>
  );
}

export function NoMatchState({
  message,
  onClear,
}: {
  message: string;
  onClear: () => void;
}) {
  return (
    <Centered>
      <p className="font-medium">{message}</p>
      <Button type="button" onClick={onClear}>
        Wyczyść filtry
      </Button>
    </Centered>
  );
}
