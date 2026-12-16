import { CheckCheck, LoaderCircle, Package, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SPIN } from "@/modules/background-actions/components/list/status";

const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-col items-center gap-3 px-4 py-16 text-center [&>svg]:size-10">
    {children}
  </div>
);

const PREPARE = "Przygotuj propozycje";

export function NeverChecked({ onPrepare }: { onPrepare: () => void }) {
  return (
    <Empty>
      <Package aria-hidden />
      <p className="font-medium">Nie ma jeszcze propozycji</p>
      <p className="max-w-120 text-sm text-muted-foreground">
        Sprawdzimy aktywne oferty i zestawy na Allegro, a potem dobierzemy
        obuwie z sezonu. Nic nie zostanie opublikowane bez Twojej zgody.
      </p>
      <Button type="button" variant="important" onClick={onPrepare}>
        {PREPARE}
      </Button>
    </Empty>
  );
}

export function Checking() {
  return (
    <Empty>
      <p role="status" className="flex items-center gap-2 font-medium">
        <LoaderCircle aria-hidden className={cn("size-4", SPIN)} /> Sprawdzam
        oferty i zestawy na Allegro
      </p>
      <p className="text-sm text-muted-foreground">
        Możesz wyjść z tej strony. Damy znać, gdy propozycje będą gotowe.
      </p>
    </Empty>
  );
}

export function AllHaveBundles({ checkedAt }: { checkedAt: string }) {
  return (
    <Empty>
      <CheckCheck aria-hidden />
      <p className="font-medium">Wszystkie modele mają już zestaw</p>
      <p className="text-sm text-muted-foreground">Sprawdzono {checkedAt}.</p>
    </Empty>
  );
}

const FAILED_TITLE = "Nie udało się pobrać wszystkich zestawów z Allegro";

/** `MAX_ATTEMPTS` of F9, whose module is for the server only. */
const ATTEMPTS = 3;

/** What F9 knows about the failed check. Undefined: not read, the page says what the mockup says. */
export type CheckFailure = { reason?: string; attempts: number };

/**
 * The first sentence is the reason of F9; the explanation of an incomplete list belongs only to the failed download.
 * The three attempts are named only when there were three.
 */
function failureText(failure: CheckFailure | undefined) {
  const reason = failure?.reason?.replace(/\.$/, "");
  const download = !reason || reason === FAILED_TITLE;
  return {
    title: download ? FAILED_TITLE : reason,
    download,
    tried:
      !failure || failure.attempts >= ATTEMPTS
        ? `Panel próbował ${ATTEMPTS} razy.`
        : "",
  };
}

export function CheckFailed({
  failure,
  onRetry,
}: {
  failure: CheckFailure | undefined;
  onRetry: () => void;
}) {
  const { title, download, tried } = failureText(failure);
  return (
    <Empty>
      <TriangleAlert aria-hidden className="text-destructive" />
      <p className="max-w-128 font-medium">{title}</p>
      {(download || tried) && (
        <p className="max-w-128 text-sm text-muted-foreground">
          {download &&
            "Nie pokazujemy niepełnej listy, bo modele z zestawem wyglądałyby na modele bez zestawu. "}
          {tried}
        </p>
      )}
      <Button type="button" onClick={onRetry}>
        Spróbuj ponownie
      </Button>
    </Empty>
  );
}

/** The last check failed, the proposals of the one before stay below. */
export function CheckFailedNotice({
  failure,
  checkedAt,
  onRetry,
}: {
  failure: CheckFailure | undefined;
  checkedAt: string;
  onRetry: () => void;
}) {
  const { title, tried } = failureText(failure);
  return (
    <Alert variant="destructive" role="alert">
      <TriangleAlert aria-hidden />
      <span className="grow">
        <span className="font-medium">
          {/[.!?…]$/.test(title) ? title : `${title}.`}
        </span>{" "}
        {tried} Poniżej są propozycje sprawdzone {checkedAt}.
      </span>
      <Button type="button" size="sm" onClick={onRetry}>
        Spróbuj ponownie
      </Button>
    </Alert>
  );
}
