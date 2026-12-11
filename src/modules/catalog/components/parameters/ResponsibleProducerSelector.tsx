import { useFormContext } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import { FormField, FormLabel } from "@/components/ui/form";
import type { Product } from "@/modules/catalog/schemas";
import type { OfferOption } from "@/modules/offers/schemas";

export default function ResponsibleProducerSelector({
  producers,
  disabled = false,
}: {
  producers: OfferOption[];
  disabled?: boolean;
}) {
  const { control } = useFormContext<Pick<Product, "responsibleProducer">>();

  return (
    <div>
      <h3 className="font-medium">Producent odpowiedzialny</h3>
      <div className="mt-2">
        <FormLabel className="text-sm opacity-85 font-normal">AL1</FormLabel>
        {producers.length > 0 ? (
          <FormField
            rules={{
              required: "Producent odpowiedzialny dla AL1 jest wymagany.",
            }}
            control={control}
            name="responsibleProducer.AL1"
            render={({ field }) => (
              <SingleSelect
                onChange={field.onChange}
                value={field.value}
                availableOptions={producers.map(({ name }) => ({
                  name,
                  value: name,
                }))}
                disabled={disabled}
              />
            )}
          />
        ) : (
          <p className="text-sm">Allegro nie zwróciło listy producentów.</p>
        )}
      </div>
    </div>
  );
}
