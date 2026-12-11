"use client";

import axios from "axios";
import { redirect } from "next/navigation";
import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import MiniLoader from "@/components/admin/MiniLoader";
import { FormField, FormLabel } from "@/components/ui/form";
import { ResponsibleProducersResponse } from "@/modules/offers/server/allegro/responsibleProducers";
import { ProductParametersFormData } from "./EditProductParametersForm";

// Konto AL2 jest zamknięte, selektor obsługuje wyłącznie AL1.
const allegroChannels = ["AL1"] as const;

export default function ResponsibleProducerSelector({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const [availableResponsibleProducers, setAvailableResponsibleProducers] =
    useState<ResponsibleProducersResponse>();

  const { control } = useFormContext<ProductParametersFormData>();

  useEffect(() => {
    (async () => {
      try {
        const { data }: { data: ResponsibleProducersResponse } =
          await axios.get("/api/allegro/responsible-producers");
        setAvailableResponsibleProducers(data);
      } catch (err) {
        redirect("/admin-auth/allegro-connect");
      }
    })();
  }, []);

  return availableResponsibleProducers &&
    availableResponsibleProducers.AL1?.length > 0 ? (
    <div>
      <h3 className="font-medium">Producent odpowiedzialny</h3>
      {allegroChannels.map((channel) => (
        <div key={channel} className="mt-2">
          <FormLabel className="text-sm opacity-85 font-normal">
            {channel}
          </FormLabel>
          <FormField
            rules={{
              required: `Producent odpowiedzialny dla ${channel} jest wymagany.`,
            }}
            control={control}
            name={`responsibleProducer.${channel}`}
            render={({ field }) => (
              <SingleSelect
                onChange={field.onChange}
                value={field.value}
                availableOptions={availableResponsibleProducers[channel].map(
                  (producer) => ({
                    name: producer.name,
                    value: producer.name,
                  }),
                )}
                disabled={disabled}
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
