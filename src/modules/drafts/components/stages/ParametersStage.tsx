import { variantName } from "@/modules/drafts/colors";
import CategoryCard from "./parameters/CategoryCard";
import ModelFieldsCard from "./parameters/ModelFieldsCard";
import ParametersAi from "./parameters/ParametersAi";
import type { StageProps } from "./types";

export default function ParametersStage(props: StageProps<"parameters">) {
  const { draft, lists } = props;
  const { brand, manufacturerCode, colors } = draft;
  const isForChildren =
    lists.categories.find(({ id }) => id === draft.categoryId)?.rootCategory ===
    "obuwie dziecięce";

  return (
    <>
      <ParametersAi {...props} />
      <CategoryCard {...props} />
      <ModelFieldsCard {...props} />
      <p className="text-sm text-muted-foreground">
        Znane z importu: {brand} {manufacturerCode},{" "}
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
