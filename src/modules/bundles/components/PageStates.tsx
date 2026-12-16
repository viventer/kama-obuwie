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

export function CheckFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Empty>
      <TriangleAlert aria-hidden className="text-destructive" />
      <p className="font-medium">{FAILED_TITLE}</p>
      <p className="max-w-128 text-sm text-muted-foreground">
        Nie pokazujemy niepełnej listy, bo modele z zestawem wyglądałyby na
        modele bez zestawu. Panel próbował 3 razy.
      </p>
      <Button type="button" onClick={onRetry}>
        Spróbuj ponownie
      </Button>
    </Empty>
  );
}

/** The last check failed, the proposals of the one before stay below. */
export function CheckFailedNotice({
  checkedAt,
  onRetry,
}: {
  checkedAt: string;
  onRetry: () => void;
}) {
  return (
    <Alert variant="destructive" role="alert">
      <TriangleAlert aria-hidden />
      <span className="grow">
        <span className="font-medium">{FAILED_TITLE}.</span> Panel próbował 3
        razy. Poniżej są propozycje sprawdzone {checkedAt}.
      </span>
      <Button type="button" size="sm" onClick={onRetry}>
        Spróbuj ponownie
      </Button>
    </Alert>
  );
}
