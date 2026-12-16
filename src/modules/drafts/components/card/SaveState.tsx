import { Check, CircleAlert, LoaderCircle, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SaveStatus } from "@/modules/drafts/saveQueue";

export default function SaveState({
  status,
  isReadOnly,
  onRetry,
}: {
  status: SaveStatus;
  isReadOnly: boolean;
  onRetry: () => void;
}) {
  // A conflict has its own banner over the stage.
  if (status.kind === "failed")
    return (
      <div
        role="alert"
        className="flex items-center gap-2 text-sm text-destructive"
      >
        <CircleAlert aria-hidden className="size-4 shrink-0" />
        Nie zapisano ostatniej zmiany. {status.message}
        <Button size="sm" onClick={onRetry}>
          Spróbuj ponownie
        </Button>
      </div>
    );
  const [Icon, text] =
    isReadOnly || status.kind === "conflict"
      ? [Lock, "Tylko podgląd"]
      : status.kind === "saving"
        ? [LoaderCircle, "Zapisuję…"]
        : [Check, "Zapisano"];
  return (
    <p
      role="status"
      className="flex items-center gap-2 text-sm text-muted-foreground"
    >
      <Icon
        aria-hidden
        className={`size-4 ${Icon === LoaderCircle ? "animate-spin" : ""}`}
      />
      {text}
    </p>
  );
}
