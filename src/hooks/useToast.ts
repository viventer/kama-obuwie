import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";

/**
 * The Toaster is unstyled, so a button of a toast has to bring its own look.
 * A plain filled button: the toast already has a border, a bordered button inside looks bad.
 */
const ACTION_BUTTON = buttonVariants({ size: "sm", className: "ml-auto" });

export const useToast = () => {
  const showToast = (
    message: string,
    variant: "default" | "success" | "error" = "default",
    duration?: number, // czas w milisekundach, domyślnie 4000ms (4s)
    action?: { label: string; onClick: () => void },
  ) => {
    const toastOptions = {
      duration: duration || (variant === "error" ? 8000 : 4000), // błędy dłużej, reszta krócej
      ...(action
        ? { action, classNames: { actionButton: ACTION_BUTTON } }
        : {}),
    };

    if (variant === "success") {
      toast.success(message, {
        className: "border-success",
        ...toastOptions,
      });
    } else if (variant === "error") {
      toast.error(message, {
        className: "border-destructive",
        ...toastOptions,
      });
    } else {
      toast(message, {
        className: "border-accent",
        ...toastOptions,
      });
    }
  };

  return { showToast };
};
