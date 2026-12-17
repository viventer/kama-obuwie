"use client";

import { Button } from "@/components/admin/ui/button";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { downloadAllegroCustomersAction } from "@/modules/stats/actions";

export default function DownloadAllegroCustomersButton() {
  const { showToast } = useToast();
  const run = useRunAction({
    loading: true,
    noResponse: "Nie udało się wygenerować pliku CSV z klientami Allegro.",
  });

  const handleDownload = async () => {
    const result = await run(downloadAllegroCustomersAction());
    if (!result) return;
    const { csv, filename, count } = result.data;

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showToast(`Pobrano listę ${count} klientów Allegro.`, "success");
  };

  return (
    <Button onClick={handleDownload}>Pobierz listę klientów Allegro</Button>
  );
}
