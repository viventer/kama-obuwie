"use client";

import axios from "axios";
import { redirect } from "next/navigation";
import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import MiniLoader from "@/components/admin/MiniLoader";
import { FormField, FormLabel } from "@/components/ui/form";
import type { PostOfferFormValues } from "../../post-offer";

export type ReturnPolicy = {
  id: string;
  name: string;
};

export type ReturnPoliciesResponse = {
  AL1: ReturnPolicy[];
};

// Konto AL2 jest zamknięte, selektor obsługuje wyłącznie AL1.
const allegroChannels = ["AL1"] as const;

export default function ReturnPolicySelector() {
  const [availableReturnPolicies, setAvailableReturnPolicies] =
    useState<ReturnPoliciesResponse>();

  const { control } = useFormContext<PostOfferFormValues>();

  useEffect(() => {
    (async () => {
      try {
        const { data }: { data: ReturnPoliciesResponse } = await axios.get(
          "/api/allegro/return-policies",
        );
        setAvailableReturnPolicies(data);
      } catch (err) {
        redirect("/admin-auth/allegro-connect");
      }
    })();
  }, []);

  return availableReturnPolicies && availableReturnPolicies.AL1.length > 0 ? (
    <div>
      <h3 className="font-medium">Polityki zwrotów</h3>
      {allegroChannels.map((channel) => (
        <div key={channel} className="mt-2">
          <FormLabel className="text-sm opacity-85 font-normal">
            {channel}
          </FormLabel>
          <FormField
            rules={{
              required: `Polityka zwrotów dla ${channel} jest wymagana.`,
            }}
            control={control}
            name={`returnPolicy.${channel}`}
            render={({ field }) => (
              <SingleSelect
                onChange={field.onChange}
                value={field.value}
                availableOptions={availableReturnPolicies[channel].map(
                  (policy) => ({
                    name: policy.name,
                    value: policy.id,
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
