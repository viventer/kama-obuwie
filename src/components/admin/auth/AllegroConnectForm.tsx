"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Loader from "@/components/admin/Loader";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/hooks/useToast";

export default function AllegroConnectForm({
  isConnected,
  isIncorrectAccount,
}: {
  isConnected: boolean;
  isIncorrectAccount: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  useEffect(() => {
    // Deferred, because a toast shown before the Toaster in the root layout mounts is lost.
    const timer = setTimeout(() => {
      if (isIncorrectAccount) {
        showToast("Podłącz prawidłowe konto Allegro.", "error");
      }
      if (isConnected) {
        router.replace("/admin-panel");
        showToast("Konto Allegro zostało już podłączone.");
      }
    });
    return () => clearTimeout(timer);
  }, [isConnected, isIncorrectAccount]);

  if (isConnected) return <Loader />;

  return (
    <Card className="w-full max-w-[600px]">
      <CardHeader>
        <CardTitle className="text-text">Podłącz konto Allegro</CardTitle>
        <CardDescription>
          Podłączenie konta Allegro jest wymagane, aby uzyskać dostęp do funkcji
          związanych z Allegro w panelu administracyjnym.
        </CardDescription>
      </CardHeader>
      <CardContent className="my-2 flex gap-4">
        <button
          type="button"
          onClick={() =>
            window.location.assign("/api/auth/allegro?account=AL1")
          }
          className="text-l border-[0.1rem] border-solid border-primary flex items-center gap-2 px-3 py-2 rounded-md hover:border-accent hover:cursor-pointer text-text"
        >
          Podłącz konto AL1
        </button>
      </CardContent>
    </Card>
  );
}
