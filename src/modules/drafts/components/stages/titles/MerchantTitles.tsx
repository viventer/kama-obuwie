"use client";

import { useId } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { variantName } from "@/modules/drafts/colors";
import {
  isFieldDisabled,
  MERCHANT_TITLE_LENGTH,
  merchantTitleOf,
} from "@/modules/drafts/stages";
import DraftPicture from "../description/DraftPicture";
import type { StageProps } from "../types";

/** The Merchant Center titles. Each follows the offer title until somebody types in it. */
export default function MerchantTitles(props: StageProps<"titles">) {
  const { draft, photos, save, disabled, only } = props;
  const id = useId();
  // The switch is not a field a correction can point at.
  const isClosed = disabled || (only !== null && only !== "all");

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Tytuły Merchant Center</h2>
        </CardTitle>
        <CardDescription>
          Wpisują się same z tytułów ofert. Tytuł zmieniony tutaj ręcznie już
          się sam nie zmieni.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${id}-add`}
            checked={draft.offerSettings.addToMerchantCenter}
            disabled={isClosed}
            onCheckedChange={(checked) =>
              void save((current) => ({
                ...current,
                addToMerchantCenter: checked === true,
              }))
            }
          />
          <Label htmlFor={`${id}-add`}>Dodaj do Merchant Center</Label>
        </div>
        {draft.colors.map((color) => {
          const field = `merchantTitle:${color.id}` as const;
          return (
            <div
              key={color.id}
              className="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-4"
            >
              <DraftPicture
                photo={photos[color.photoIds[0]]}
                alt={variantName(color)}
              />
              <div data-field={field} className="flex min-w-0 flex-col gap-2">
                <Label htmlFor={`${id}-${color.id}`}>
                  {variantName(color)}
                </Label>
                <Input
                  id={`${id}-${color.id}`}
                  value={merchantTitleOf(color)}
                  maxLength={MERCHANT_TITLE_LENGTH.max}
                  autoComplete="off"
                  className="h-12 max-w-none text-lg md:text-lg"
                  disabled={
                    !draft.offerSettings.addToMerchantCenter ||
                    isFieldDisabled(props, field)
                  }
                  onChange={(event) => {
                    const merchantTitle = event.target.value;
                    void save((current) => ({
                      ...current,
                      colors: current.colors.map((other) =>
                        other.id === color.id
                          ? { ...other, merchantTitle }
                          : other,
                      ),
                    }));
                  }}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
