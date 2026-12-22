import { CircleCheck, Lock } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/admin/ui/button";

/** "Brak uprawnień": the connection of the account has no scope of messages. The list is empty then. */
export function NoScope({ connectHref }: { connectHref: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
      <Lock aria-hidden className="size-10 text-muted-foreground" />
      <p className="text-lg font-medium">
        Połączenie z Allegro nie obejmuje wiadomości. Połącz konto ponownie.
      </p>
      <p className="max-w-xl text-sm text-muted-foreground">
        Bez tego nie pobierzemy wiadomości, dyskusji ani reklamacji. Lista i
        wskaźnik wrócą po pierwszym pobraniu.
      </p>
      <Button asChild variant="important">
        <a href={connectHref}>Połącz konto ponownie</a>
      </Button>
    </div>
  );
}

/** Nothing waits in "W toku" of this tab. */
export function NothingToDo({ allHref }: { allHref: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
      <CircleCheck aria-hidden className="size-10 text-muted-foreground" />
      <p className="text-lg font-medium">
        Wszystko odpisane. Nowe wiadomości sprawdzamy co 15 minut (7:00–21:00).
      </p>
      <Button asChild variant="link">
        <Link href={allHref}>Wszystkie z 90 dni</Link>
      </Button>
    </div>
  );
}

/** What the page shows while the thread is read: the same shape, so nothing jumps. */
export function ThreadSkeleton() {
  const bar = (width: string, height = "h-3.5") => (
    <span
      className={`block animate-pulse rounded-xs bg-foreground/15 ${height}`}
      style={{ width }}
    />
  );
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex min-w-0 flex-col gap-3 rounded-xs border bg-card p-4"
    >
      <span className="sr-only">Ładowanie sprawy</span>
      {bar("40%", "h-5")}
      {bar("65%")}
      <div className="mt-4">{bar("70%", "h-16")}</div>
      <div className="mt-4">{bar("100%", "h-44")}</div>
    </div>
  );
}

export function QueueSkeleton() {
  return (
    <aside
      aria-label="Ładowanie listy"
      aria-busy="true"
      className="flex flex-col gap-2"
    >
      {Array.from({ length: 5 }, (_, index) => (
        <span
          key={index}
          className="block h-16 animate-pulse rounded-xs bg-foreground/15"
        />
      ))}
    </aside>
  );
}
