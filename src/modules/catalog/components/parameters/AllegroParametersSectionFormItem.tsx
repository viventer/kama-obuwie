import InputFormItem from "@/modules/catalog/components/form/InputFormItem";
import MultipleSearchSelect from "@/modules/catalog/components/form/MultipleSearchSelect";
import SingleSearchSelect from "@/modules/catalog/components/form/SingleSearchSelect";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";

export default function AllegroParametersSectionFormItem({
  parameter,
  onChange,
  value,
}: {
  parameter: AllegroProductParameter;
  onChange: (...event: any[]) => void;
  value: string | number | boolean | string[] | number[];
}) {
  if (
    parameter.type === "dictionary" &&
    parameter.restrictions?.multipleChoices
  ) {
    return (
      <MultipleSearchSelect
        label={parameter.name}
        value={value as string[]}
        onChange={onChange}
        options={
          parameter.dictionary?.map((el) => ({
            label: el.value,
            value: el.value,
          })) || []
        }
      />
    );
  }

  if (parameter.type === "dictionary") {
    return (
      <SingleSearchSelect
        label={parameter.name}
        value={value as string}
        onChange={onChange}
        options={
          parameter.dictionary?.map((el) => ({
            label: el.value,
            value: el.value,
          })) || []
        }
      />
    );
  }

  if (parameter.type === "string" || parameter.type === "float") {
    return (
      <InputFormItem
        label={parameter.name}
        type={parameter.type === "string" ? "text" : "number"}
        value={value as string | number}
        onChange={onChange}
      />
    );
  }

  return (
    <InputFormItem
      label={parameter.name}
      type="text"
      value={value as string}
      onChange={onChange}
    />
  );
}
