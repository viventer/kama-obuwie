"use client";

import axios from "axios";
import { redirect } from "next/navigation";
import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import MiniLoader from "@/components/admin/MiniLoader";
import { FormField, FormLabel } from "@/components/ui/form";
import type { PostOfferFormValues } from "../../post-offer";

export type ShippingRate = {
  id: string;
  name: string;
  marketplaces: object;
};

export type ShippingRatesResponse = {
  AL1: { shippingRates: ShippingRate[] };
};

// Konto AL2 jest zamknięte, selektor obsługuje wyłącznie AL1.
const allegroChannels = ["AL1"] as const;

export default function ShippingRatesSelector() {
  const [availableShippingRates, setAvailableShippingRates] =
    useState<ShippingRatesResponse>();

  const { control } = useFormContext<PostOfferFormValues>();

  useEffect(() => {
    (async () => {
      try {
        const { data }: { data: ShippingRatesResponse } = await axios.get(
          "/api/allegro/shipping-rates",
        );
        setAvailableShippingRates(data);
      } catch (err) {
        redirect("/admin-auth/allegro-connect");
      }
    })();
  }, []);

  return availableShippingRates &&
    availableShippingRates.AL1?.shippingRates?.length > 0 ? (
    <div>
      <h3 className="font-medium">Cenniki dostaw</h3>
      {allegroChannels.map((channel) => (
        <div key={channel} className="mt-2">
          <FormLabel className="text-sm opacity-85 font-normal">
            {channel}
          </FormLabel>
          <FormField
            rules={{ required: `Cennik dostaw dla ${channel} jest wymagany.` }}
            control={control}
            name={`shippingRates.${channel}.allegroId`}
            render={({ field }) => (
              <SingleSelect
                onChange={field.onChange}
                value={field.value}
                availableOptions={availableShippingRates[
                  channel
                ].shippingRates.map((rate) => ({
                  name: rate.name,
                  value: rate.id,
                }))}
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
