"use client";

import axios from "axios";
import { redirect } from "next/navigation";
import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import MiniLoader from "@/components/admin/MiniLoader";
import { FormField, FormLabel } from "@/components/ui/form";
import type { PostOfferFormValues } from "../../post-offer";

export type Warranty = {
  id: string;
  name: string;
};

export type WarrantiesResponse = {
  AL1: Warranty[];
};

// Konto AL2 jest zamknięte, selektor obsługuje wyłącznie AL1.
const allegroChannels = ["AL1"] as const;

export default function WarrantySelector() {
  const [availableWarranties, setAvailableWarranties] =
    useState<WarrantiesResponse>();

  const { control } = useFormContext<PostOfferFormValues>();

  useEffect(() => {
    (async () => {
      try {
        const { data }: { data: WarrantiesResponse } = await axios.get(
          "/api/allegro/warranties",
        );
        setAvailableWarranties(data);
      } catch (err) {
        redirect("/admin-auth/allegro-connect");
      }
    })();
  }, []);

  return availableWarranties && availableWarranties.AL1.length > 0 ? (
    <div>
      <h3 className="font-medium">Warunki gwarancji</h3>
      {allegroChannels.map((channel) => (
        <div key={channel} className="mt-2">
          <FormLabel className="text-sm opacity-85 font-normal">
            {channel}
          </FormLabel>
          <FormField
            control={control}
            name={`warranty.${channel}`}
            render={({ field }) => (
              <SingleSelect
                onChange={field.onChange}
                value={field.value}
                availableOptions={availableWarranties[channel].map(
                  (warranty) => ({
                    name: warranty.name,
                    value: warranty.id,
                  }),
                )}
              />
            )}
          />
        </div>
      ))}
    </div>
  ) : (
    <MiniLoader />
  );
}
