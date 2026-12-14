import type { FieldValues, UseFormReturn } from "react-hook-form";

/** Checks the fields of a form and returns the message for the first error, or null. */
export async function findFieldError<T extends FieldValues>(
  form: UseFormReturn<T>,
): Promise<string | null> {
  if (await form.trigger()) return null;
  const { errors } = form.formState;
  const first = Object.values(errors).find((error) => error?.message);
  return String(first?.message || "Formularz zawiera błędy");
}
