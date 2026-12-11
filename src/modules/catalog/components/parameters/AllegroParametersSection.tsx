"use client";

import { useEffect, useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import MiniLoader from "@/components/admin/MiniLoader";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useRunAction } from "@/hooks/useRunAction";
import { getAllegroParametersAction } from "@/modules/catalog/actions";
import { ProductWithId } from "@/modules/catalog/schemas";
import type { AllegroProductParameter } from "@/modules/catalog/server/allegroProducts";
import AllegroParametersSectionFormItem from "./AllegroParametersSectionFormItem";

export const allegroParametersToSkip = [
  "Rozmiar",
  "Rozmiar (new)",
  "Długość wkładki wew.",
  "Kod producenta",
  "Długość wkładki",
  "Kolor",
  "Odcień",
  "Kolor dodatkowy",
  "Rozmiar zakresowy",
  "EAN (GTIN)",
  "EAN",
];

export default function AllegroParametersSection({
  allegroCategoryId,
}: {
  allegroCategoryId: string | undefined;
}) {
  const [optionalParameters, setOptionalParameters] =
    useState<AllegroProductParameter[]>();
  const [requiredParameters, setRequiredParameters] =
    useState<AllegroProductParameter[]>();

  const run = useRunAction();
  const { control, watch, setValue } = useFormContext<ProductWithId>();
  const currentParams = watch("parameters") || { required: {}, optional: {} };

  const updateCurrentParams = (
    paramsList: AllegroProductParameter[],
    type: "optional" | "required",
  ) => {
    const allowedParamNames = paramsList.map((p) => p.name);
    const filteredParams = Object.fromEntries(
      Object.entries(currentParams[type]).filter(([key]) =>
        allowedParamNames.includes(key),
      ),
    );
    setValue(`parameters.${type}`, filteredParams);
  };

  useEffect(() => {
    if (!allegroCategoryId) return;

    const fetchParameters = async () => {
      try {
        const result = await run(
          getAllegroParametersAction({ allegroCategoryId }),
          "Nie udało się pobrać parametrów Allegro",
        );
        if (!result) return;

        const listData: AllegroProductParameter[] = Object.values(result.data);
        const optional = listData.filter(
          (p) =>
            (p.required === false || p.name === "EAN (GTIN)") &&
            !allegroParametersToSkip.includes(p.name),
        );
        const required = listData.filter(
          (p) =>
            p.required === true &&
            p.name !== "EAN (GTIN)" &&
            !allegroParametersToSkip.includes(p.name),
        );

        updateCurrentParams(optional, "optional");
        updateCurrentParams(required, "required");

        setOptionalParameters(optional);
        setRequiredParameters(required);
      } catch (error) {
        console.error("Error fetching parameters:", error);
      }
    };

    fetchParameters();
  }, [allegroCategoryId]);

  if (!allegroCategoryId) {
    return null;
  }

  if (!optionalParameters || optionalParameters.length === 0) {
    return <MiniLoader />;
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        {requiredParameters?.map((parameter) => (
          <Controller
            key={parameter.name}
            control={control}
            name={`parameters.required.${parameter.name}`}
            defaultValue={currentParams?.required?.[parameter.name] || ""}
            rules={{ required: true }}
            render={({ field }) => (
              <AllegroParametersSectionFormItem
                key={parameter.name}
                parameter={parameter}
                onChange={field.onChange}
                value={field.value}
              />
            )}
          />
        ))}
      </div>

      <Accordion
        type="single"
        collapsible
        defaultValue=""
        className="shadow-md bg-background/50 rounded-xs max-w-md px-4"
      >
        <AccordionItem value="optional">
          <AccordionTrigger className="font-medium text-lg hover:cursor-pointer">
            Parametry opcjonalne
          </AccordionTrigger>
          <AccordionContent className="flex flex-col gap-4 pt-2">
            {optionalParameters.map((parameter) => (
              <Controller
                key={parameter.name}
                control={control}
                name={`parameters.optional.${parameter.name}`}
                defaultValue={currentParams?.optional?.[parameter.name] || ""}
                render={({ field }) => (
                  <AllegroParametersSectionFormItem
                    key={parameter.name}
                    parameter={parameter}
                    onChange={field.onChange}
                    value={field.value}
                  />
                )}
              />
            ))}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
  );
}
