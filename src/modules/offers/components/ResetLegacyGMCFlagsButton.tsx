"use client";

import { Button } from "@/components/admin/ui/button";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { resetLegacyMerchantCenterFlagsAction } from "../actions";

export default function ResetLegacyGMCFlagsButton() {
  const { showToast } = useToast();
  const runAction = useRunAction({ loading: true });

  const handleReset = async () => {
    const confirmed = window.confirm(
      "Zresetować isAddedToMerchantCenter dla wszystkich ofert legacy? Używaj tylko do naprawy fałszywych flag.",
    );
    if (!confirmed) return;

    const reset = await runAction(resetLegacyMerchantCenterFlagsAction());
    if (!reset) return;
    showToast(
      `Zresetowano flagi GMC dla ${reset.data.resetCount} ofert legacy.`,
      "success",
    );
  };

  return (
    <Button variant="outline" onClick={handleReset}>
      Reset flag GMC (legacy)
    </Button>
  );
}
