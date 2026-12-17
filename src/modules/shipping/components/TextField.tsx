"use client";

import {
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";
import { Input } from "@/components/admin/ui/input";
import { FormField, FormItem, FormLabel } from "@/components/ui/form";

/** A labelled text input of a label form. */
export default function TextField<T extends FieldValues>({
  control,
  name,
  label,
}: {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <Input {...field} />
        </FormItem>
      )}
    />
  );
}
