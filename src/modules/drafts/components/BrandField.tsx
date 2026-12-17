"use client";

import { useId } from "react";
import { Input } from "@/components/admin/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { isNoBrand, NO_BRAND } from "../modelKey";

/** The brand, or "Bez marki", which hides the field and saves the brand Allegro has for such models. */
export default function BrandField({
  value,
  onChange,
  disabled,
  id,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  /** Of the input, for a label outside. Without it the input is labelled by its placeholder. */
  id?: string;
  className?: string;
}) {
  const switchId = useId();
  const hasNoBrand = isNoBrand(value);
  return (
    <div className="flex items-center gap-3">
      {!hasNoBrand && (
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          maxLength={32}
          placeholder="Marka"
          aria-label={id ? undefined : "Marka"}
          autoComplete="off"
          className={cn("w-40", className)}
        />
      )}
      <div className="flex items-center gap-2">
        <Switch
          id={switchId}
          checked={hasNoBrand}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(checked ? NO_BRAND : "")}
        />
        <Label htmlFor={switchId} className="text-sm font-normal">
          Bez marki
        </Label>
      </div>
    </div>
  );
}
