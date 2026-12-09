"use client";

import { useFormContext } from "react-hook-form";
import { PostOfferFormValues } from "./PostOfferForm";
import { useEffect, useState } from "react";
import axios from "axios";
import { FormField, FormLabel } from "@/components/ui/form";
import SingleSelect from "../../global/form/SingleSelect";
import MiniLoader from "../../global/MiniLoader";
import { redirect } from "next/navigation";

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
          "/api/allegro/return-policies"
        );
        setAvailableReturnPolicies(data);
      } catch (err) {
        redirect("/admin-auth/allegro-connect");
      }
    })();
  }, []);

  return availableReturnPolicies &&
    availableReturnPolicies.AL1.length > 0 ? (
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
                  })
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
