import { DownloadIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/useRunAction";
import { createRawPhotosArchiveAction } from "@/modules/drafts/actions";

/** "Pobierz surowe zdjęcia (ZIP)" of the stage Zdjęcia. */
export default function RawPhotosButton({ draftId }: { draftId: string }) {
  const [isPending, setIsPending] = useState(false);
  const run = useRunAction();

  const download = async () => {
    if (isPending) return;
    setIsPending(true);
    const result = await run(
      createRawPhotosArchiveAction({ draftId }),
      "Nie udało się pobrać zdjęć",
    );
    setIsPending(false);
    if (result) window.location.href = result.data.downloadUrl;
  };

  return (
    // `aria-disabled` and not `disabled`: the focus stays on the button.
    <Button
      size="sm"
      variant="outline"
      className="self-start"
      onClick={download}
      aria-disabled={isPending}
    >
      {isPending ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
      {isPending ? "Pakuję zdjęcia…" : "Pobierz surowe zdjęcia (ZIP)"}
    </Button>
  );
}
