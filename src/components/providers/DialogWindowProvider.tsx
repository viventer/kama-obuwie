"use client";

import { createContext, ReactNode, useContext, useRef, useState } from "react";

export interface DialogConfig {
  title: string;
  description?: string;
  content: ReactNode;
  hasCancelButton?: boolean;
  cancelText?: string;
  cancelVariant?:
    | "default"
    | "destructive"
    | "outline"
    | "secondary"
    | "ghost"
    | "link"
    | "important";
  confirmText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  confirmVariant?:
    | "default"
    | "destructive"
    | "outline"
    | "secondary"
    | "ghost"
    | "link"
    | "important";
}

interface DialogContextType {
  isOpen: boolean;
  config: DialogConfig | null;
  openDialog: (config: DialogConfig) => void;
  closeDialog: () => void;
}

const DialogContext = createContext<DialogContextType | undefined>(undefined);

export function DialogWindowProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [config, setConfig] = useState<DialogConfig | null>(null);

  const clearConfigTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const openDialog = (dialogConfig: DialogConfig) => {
    // A dialog closed a moment ago must not wipe this one when its timer fires.
    clearTimeout(clearConfigTimer.current);
    setConfig(dialogConfig);
    setIsOpen(true);
  };

  const closeDialog = () => {
    setIsOpen(false);
    // The config stays until the closing animation ends.
    clearTimeout(clearConfigTimer.current);
    clearConfigTimer.current = setTimeout(() => setConfig(null), 200);
  };

  return (
    <DialogContext.Provider
      value={{
        isOpen,
        config,
        openDialog,
        closeDialog,
      }}
    >
      {children}
    </DialogContext.Provider>
  );
}

export function useDialogWindow() {
  const context = useContext(DialogContext);
  if (context === undefined) {
    throw new Error(
      "useDialogWindow must be used within a DialogWindowProvider",
    );
  }
  return context;
}
