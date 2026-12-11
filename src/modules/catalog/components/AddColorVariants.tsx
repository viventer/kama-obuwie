"use client";

import { Button } from "@/components/ui/button";
import { FormItem, FormLabel } from "@/components/ui/form";
import { ColorVariant } from "../schemas";
import { useCatalogList } from "./CatalogListsProvider";
import ColorVariantValuesSelector from "./ColorVariantValuesSelector";

export default function AddColorVariants({
  value = [{ color: "", additionalColor: "", shade: "" }],
  onChange,
}: {
  value?: ColorVariant[];
  onChange: (value: ColorVariant[]) => void;
}) {
  const { colors, additionalColors, colorsWithShades } =
    useCatalogList("shoeColors");

  const addEmpty = () => {
    onChange([...value, { color: "", additionalColor: "", shade: "" }]);
  };

  return (
    <FormItem>
      <FormLabel>Warianty kolorystyczne</FormLabel>
      {value.map((colorVariant, index) => (
        <ColorVariantValuesSelector
          key={index}
          index={index}
          value={value}
          onChange={onChange}
          colorOptions={colors}
          additionalColorOptions={additionalColors}
          colorsWithShades={colorsWithShades}
        />
      ))}
      <Button onClick={addEmpty}>Dodaj wariant</Button>
    </FormItem>
  );
}
