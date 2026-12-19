"use client";

import { useId } from "react";
import { Input } from "@/components/admin/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/**
 * The brand, or "Bez marki", which only hides the field and clears the brand: the model has none. The switch is the
 * state of the screen, not of the draft, so the owner of the field keeps it.
 */
export default function BrandField({
  value,
  onChange,
  hasNoBrand,
  onHasNoBrandChange,
  disabled,
  id,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  hasNoBrand: boolean;
  onHasNoBrandChange: (hasNoBrand: boolean) => void;
  disabled: boolean;
  /** Of the input, for a label outside. Without it the input is labelled by its placeholder. */
  id?: string;
  className?: string;
}) {
  const switchId = useId();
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
          onCheckedChange={onHasNoBrandChange}
        />
        <Label htmlFor={switchId} className="text-sm font-normal">
          Bez marki
        </Label>
      </div>
    </div>
  );
}
