"use client";

import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { type ReactNode, useRef } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * Above the history sheet (z-110). The shared content keeps its overlay at z-50,
 * which would sit under that sheet, so the overlay and the content are set here.
 *
 * Cancel is a Radix cancel so the dialog focuses it on open (Tab then stays
 * inside). There is no trigger, and the dialog would otherwise drop focus on
 * close, so the control that was focused before open gets it back.
 *
 * `container` portals the dialog into the sheet. A portal on `document.body`
 * is hidden by the sheet (`aria-hidden`) and kept out of its focus trap, so
 * Tab and Escape never reach it.
 */
export function RulesDialog({
  open,
  title,
  description,
  cancelLabel,
  confirmLabel,
  confirmVariant,
  confirmDisabled,
  confirmIcon,
  container,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  confirmVariant: "important" | "destructive";
  confirmDisabled?: boolean;
  confirmIcon?: ReactNode;
  /** DOM node of the sheet, when this dialog must stack above it. */
  container?: HTMLElement | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current && typeof document !== "undefined") {
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement ? active : null;
  }
  wasOpen.current = open;

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogPortal container={container ?? undefined}>
        <AlertDialogOverlay className="z-[130]" />
        <AlertDialogPrimitive.Content
          className="fixed top-1/2 left-1/2 z-[130] grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xs border bg-background p-6 shadow-lg sm:max-w-lg"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
        >
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogPrimitive.Cancel asChild>
              <Button type="button" variant="outline" onClick={onCancel}>
                {cancelLabel}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <Button
              type="button"
              variant={confirmVariant}
              disabled={confirmDisabled}
              onClick={onConfirm}
            >
              {confirmIcon}
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPrimitive.Content>
      </AlertDialogPortal>
    </AlertDialog>
  );
}
