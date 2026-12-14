"use client";

import { useDialogWindow } from "@/components/providers/DialogWindowProvider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function GlobalDialogWindow() {
  const { isOpen, config, closeDialog } = useDialogWindow();

  if (!config) return null;

  // Close first, so that the callback may open the next dialog.
  const handleConfirm = () => {
    closeDialog();
    config.onConfirm?.();
  };

  const handleCancel = () => {
    closeDialog();
    config.onCancel?.();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="max-h-[90svh]">
        <DialogHeader>
          <DialogTitle>{config.title}</DialogTitle>
          {config.description && (
            <DialogDescription>{config.description}</DialogDescription>
          )}
        </DialogHeader>

        {config.content}

        <DialogFooter>
          {config.hasCancelButton === true && (
            <Button
              variant={config.cancelVariant || "outline"}
              onClick={handleCancel}
            >
              {config.cancelText || "Anuluj"}
            </Button>
          )}
          {config.onConfirm && (
            <Button
              variant={config.confirmVariant || "default"}
              onClick={handleConfirm}
            >
              {config.confirmText || "Zatwierdź"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
