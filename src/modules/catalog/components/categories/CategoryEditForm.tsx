"use client";

import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import FormWrapper from "@/components/admin/form/FormWrapper";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/useToast";
import {
  getAllegroCategoriesAction,
  updateCategoryAction,
} from "@/modules/catalog/actions";
import { CategoryWithId } from "@/modules/catalog/schemas";
import { callAction } from "../helpers/callAction";
import RootCategorySelector from "./RootCategorySelector";

export default function CategoryEditForm({
  oldData,
}: {
  oldData: CategoryWithId;
}) {
  const [allegroCategories, setAllegroCategories] = useState<
    { id: string; name: string }[]
  >([]);

  const form = useForm<CategoryWithId>({
    defaultValues: {
      name: oldData.name || "",
      rootCategory: oldData.rootCategory || "obuwie męskie",
      allegroCategoryId: oldData.allegroCategoryId || "wybierz",
      variantParameters: oldData.variantParameters || [],
    },
  });

  const selectedRootCategory = form.watch("rootCategory");
  const { showToast } = useToast();

  useEffect(() => {
    (async () => {
      const result = await callAction(
        getAllegroCategoriesAction({
          rootCategory: selectedRootCategory || "obuwie męskie",
        }),
      );
      if (result.ok) {
        setAllegroCategories(result.data);
      } else {
        showToast(result.error.message, "error");
      }
    })();
  }, [selectedRootCategory]);

  const params = useParams() as { id: string };
  const { id } = params;

  const router = useRouter();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const data = form.getValues();
    const result = await callAction(updateCategoryAction({ id, data }));
    if (!result.ok) {
      showToast(
        `Błąd aktualizacji kategorii: ${result.error.message}`,
        "error",
      );
      return;
    }
    showToast("Kategoria została zaktualizowana.", "success");
    router.push("/admin-panel/categories");
  };

  return (
    <FormWrapper headingText="Edytuj kategorię">
      <Form {...form}>
        <div className="flex flex-col gap-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormLabel>Nazwa</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="rootCategory"
            render={({ field }) => (
              <RootCategorySelector
                onChange={field.onChange}
                value={field.value}
              />
            )}
          />
          <FormField
            control={form.control}
            name="allegroCategoryId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Kategoria Allegro</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value}
                  defaultValue={
                    oldData.allegroCategoryId || allegroCategories[0]?.id
                  }
                >
                  <FormControl>
                    <SelectTrigger className="text-base border-primary ">
                      {allegroCategories.find(
                        (category) => category.id == field.value,
                      ) ? (
                        <SelectValue className="text-base z-50" />
                      ) : (
                        <p>Wybierz</p>
                      )}
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent className="bg-card border-primary">
                    {allegroCategories.map((allegroCategory) => (
                      <SelectItem
                        key={allegroCategory.id}
                        value={allegroCategory.id}
                        className="text-base z-50"
                      >
                        {allegroCategory.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />

          <Button
            type="submit"
            variant="outline"
            className="mt-8 w-fit"
            onClick={(e) => handleSubmit(e)}
          >
            Zapisz
          </Button>
        </div>
      </Form>
    </FormWrapper>
  );
}
