import { FormEvent, useEffect } from "react";
import { useForm } from "react-hook-form";
import { useDialogWindow } from "@/components/providers/DialogWindowProvider";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useSaveAction } from "@/hooks/useSaveAction";
import { useToast } from "@/hooks/useToast";
import { setAvailabilityAction } from "../actions";
import { validateAvailability } from "../availability";
import { OfferWithId } from "../schemas";
import AvailabilityField from "./forms/AvailabilityField";

export default function ChangeAvailabilityDialogContent({
  offerId,
  availability,
}: {
  offerId: string;
  availability: OfferWithId["availability"];
}) {
  const form = useForm<OfferWithId["availability"]>({
    defaultValues: availability,
    mode: "onChange",
  });

  const { showToast } = useToast();
  const runAction = useSaveAction();
  const { closeDialog } = useDialogWindow();

  const sizes = Object.keys(availability);
  useEffect(() => {
    sizes.forEach((size) => {
      const current = form.getValues(`${size}.value`);
      if (current == null) {
        form.setValue(`${size}.value`, "1");
      }
    });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const values = form.getValues();
    const invalid = validateAvailability(values, "edit");
    if (invalid) {
      showToast(invalid.message, "error");
      return;
    }
    const saved = await runAction(
      setAvailabilityAction({ offerId, availability: values }),
    );
    if (saved && !saved.hasWarnings) {
      showToast("Dostępność została zaktualizowana", "success");
    }
  };

  return (
    <Form {...form}>
      <AvailabilityField sizes={sizes} mode="edit" namePrefix="" isModal />
      <div className="flex mt-2 gap-4">
        <Button onClick={handleSubmit} className="w-fit">
          Zapisz
        </Button>
        <Button onClick={closeDialog} className="w-fit" variant="destructive">
          Odrzuć
        </Button>
      </div>
    </Form>
  );
}
