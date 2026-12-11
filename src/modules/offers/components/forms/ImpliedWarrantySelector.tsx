"use client";

import axios from "axios";
import { redirect } from "next/navigation";
import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import MiniLoader from "@/components/admin/MiniLoader";
import { FormField, FormLabel } from "@/components/ui/form";
import type { PostOfferFormValues } from "../../post-offer";

export type ImpliedWarranty = {
  id: string;
  name: string;
};

export type ImpliedWarrantiesResponse = {
  AL1: ImpliedWarranty[];
};

// Konto AL2 jest zamknięte, selektor obsługuje wyłącznie AL1.
const allegroChannels = ["AL1"] as const;

export default function ImpliedWarrantySelector() {
  const [availableImpliedWarranties, setAvailableImpliedWarranties] =
    useState<ImpliedWarrantiesResponse>();

  const { control } = useFormContext<PostOfferFormValues>();

  useEffect(() => {
    (async () => {
      try {
        const { data }: { data: ImpliedWarrantiesResponse } = await axios.get(
          "/api/allegro/implied-warranties",
        );
        setAvailableImpliedWarranties(data);
      } catch (err) {
        redirect("/admin-auth/allegro-connect");
      }
    })();
  }, []);

  return availableImpliedWarranties &&
    availableImpliedWarranties.AL1.length > 0 ? (
    <div>
      <h3 className="font-medium">Warunki reklamacji</h3>
      {allegroChannels.map((channel) => (
        <div key={channel} className="mt-2">
          <FormLabel className="text-sm opacity-85 font-normal">
            {channel}
          </FormLabel>
          <FormField
            rules={{
              required: `Warunki reklamacji dla ${channel} są wymagane.`,
            }}
            control={control}
            name={`impliedWarranty.${channel}`}
            render={({ field }) => (
              <SingleSelect
                onChange={field.onChange}
                value={field.value}
                availableOptions={availableImpliedWarranties[channel].map(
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
