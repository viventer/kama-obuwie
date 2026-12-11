import { useFormContext } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import { FormField, FormLabel } from "@/components/ui/form";
import type {
  OfferOption,
  OfferOptions,
  PostOfferFormValues,
} from "@/modules/offers/schemas";

/** Price list, return policy and warranties of the AL1 account. */
export default function OfferOptionsFields({
  options,
}: {
  options: OfferOptions;
}) {
  return (
    <>
      <OptionField
        title="Cenniki dostaw"
        name="shippingRates.AL1.allegroId"
        options={options.shippingRates}
        required="Cennik dostaw dla AL1 jest wymagany."
      />
      <OptionField
        title="Polityki zwrotów"
        name="returnPolicy.AL1"
        options={options.returnPolicies}
        required="Polityka zwrotów dla AL1 jest wymagana."
      />
      <OptionField
        title="Warunki reklamacji"
        name="impliedWarranty.AL1"
        options={options.impliedWarranties}
        required="Warunki reklamacji dla AL1 są wymagane."
      />
      <OptionField
        title="Warunki gwarancji"
        name="warranty.AL1"
        options={options.warranties}
      />
    </>
  );
}

function OptionField({
  title,
  name,
  options,
  required,
}: {
  title: string;
  name:
    | "shippingRates.AL1.allegroId"
    | "returnPolicy.AL1"
    | "impliedWarranty.AL1"
    | "warranty.AL1";
  options: OfferOption[];
  required?: string;
}) {
  const { control } = useFormContext<PostOfferFormValues>();

  return (
    <div>
      <h3 className="font-medium">{title}</h3>
      <div className="mt-2">
        <FormLabel className="text-sm opacity-85 font-normal">AL1</FormLabel>
        <FormField
          rules={{ required }}
          control={control}
          name={name}
          render={({ field }) => (
            <SingleSelect
              onChange={field.onChange}
              value={field.value}
              availableOptions={options.map((option) => ({
                name: option.name,
                value: option.id,
              }))}
            />
          )}
        />
      </div>
    </div>
  );
}
