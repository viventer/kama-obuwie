"use client";

import { useRouter } from "next/navigation";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { variantName } from "@/modules/drafts/colors";
import { openModel } from "@/modules/drafts/components/card/openModels";
import type { DraftColor } from "@/modules/drafts/schemas";
import { inheritsModel } from "@/modules/drafts/stages";
import { useUploads } from "../photos/uploadStore";
import type { StageProps } from "../types";

/** "Odłóż" of one color in the stage Wystawienie: it goes to a draft of its own, which waits for this model. */
export default function PostponeColor({
  draft,
  color,
  disabled,
  only,
  run,
  actions,
}: Pick<
  StageProps<"publish">,
  "draft" | "disabled" | "only" | "run" | "actions"
> & { color: DraftColor }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { showDialog } = useConfirmDialog();
  // Its files would arrive in a draft that no longer has the color.
  const isUploading = useUploads(draft.id).some(
    (upload) =>
      !upload.replaces &&
      upload.colorId === color.id &&
      !color.photoIds.includes(upload.photoId),
  );
  const name = variantName(color) || "kolor bez nazwy";
  const isLast = draft.colors.length < 2;
  // After the first "Wystaw" the product has the colors already. A new color of a model alone has nothing to leave.
  if (only || draft.publication || (isLast && inheritsModel(draft)))
    return null;

  const postpone = async () => {
    const answer = await run(`postpone:${color.id}`, (basis) =>
      actions.postponeColor({ ...basis, draftId: draft.id, colorId: color.id }),
    );
    // Without an answer the card already says why.
    if (!answer) return;
    if (!answer.ok) return showToast(answer.message, "error");
    const { newDraftId } = answer.data;
    openModel(newDraftId);
    showToast(`Odłożono kolor ${name}.`, "success", 6000, {
      label: "Otwórz",
      onClick: () => router.push(`/admin-panel/drafts/${newDraftId}`),
    });
  };

  const title = isLast
    ? "Nie można odłożyć ostatniego koloru"
    : isUploading
      ? "Najpierw dokończ albo usuń wgrywane zdjęcia tego koloru"
      : `Odłóż ${name} do osobnej wersji roboczej`;

  return (
    // A disabled button shows no title, so the reason is on the box around it.
    <span title={title}>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Odłóż kolor ${name}`}
        disabled={disabled || isLast || isUploading}
        onClick={() =>
          showDialog({
            message: `Odłożyć kolor ${name}?`,
            description:
              "Trafi do osobnej wersji roboczej razem ze zdjęciami. Wystawisz go dopiero po wystawieniu tego modelu.",
            confirmText: "Odłóż kolor",
            cancelText: "Anuluj",
            onConfirm: () => void postpone(),
          })
        }
      >
        Odłóż
      </Button>
    </span>
  );
}
