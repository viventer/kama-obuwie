"use client";

import { useRef } from "react";
import { variantName } from "@/modules/drafts/colors";
import { draftName } from "@/modules/drafts/modelKey";
import CategoryCard from "./parameters/CategoryCard";
import ModelFieldsCard from "./parameters/ModelFieldsCard";
import ParameterCards from "./parameters/ParameterCards";
import type { StageProps } from "./types";

export default function ParametersStage(props: StageProps<"parameters">) {
  const { draft, lists } = props;
  const { colors } = draft;
  const isForChildren =
    lists.categories.find(({ id }) => id === draft.categoryId)?.rootCategory ===
    "obuwie dziecięce";

  // Filled by the part with AI: it asks after a save whether nothing of the shown version waits any more.
  const afterSave = useRef<(categoryId: string | undefined) => void>(() => {});
  const save: StageProps<"parameters">["save"] = async (update) => {
    let changed = false;
    let categoryId: string | undefined;
    const isSaved = await props.save((current) => {
      const next = typeof update === "function" ? update(current) : update;
      changed =
        JSON.stringify([current.parameters, current.features]) !==
        JSON.stringify([next.parameters, next.features]);
      categoryId = next.categoryId;
      return next;
    });
    if (isSaved && changed) afterSave.current(categoryId);
    return isSaved;
  };
  const stage = { ...props, save };

  return (
    <>
      <CategoryCard {...stage} />
      <ParameterCards {...stage} afterSave={afterSave} />
      <ModelFieldsCard {...stage} />
      <p className="text-sm text-muted-foreground">
        Znane z modelu: {draftName(draft)},{" "}
        {colors.length > 1 ? "kolory" : "kolor"}{" "}
        {colors.map(variantName).join(", ")}. Parametry są wspólne dla
        wszystkich kolorów.
        {isForChildren &&
          colors.length > 1 &&
          " Gdy jeden kolor jest dla dziewczynki, a drugi dla chłopca, zaznacz obie wartości płci."}
      </p>
    </>
  );
}
