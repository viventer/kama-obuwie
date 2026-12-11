"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useParams, useRouter } from "next/navigation";
import { FormEvent } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { Form, FormField } from "@/components/ui/form";
import { useToast } from "@/hooks/useToast";
import {
  type Description,
  DescriptionSchema,
  EditedPhotoSchema,
  type EditedPhotoWithUrl,
  EditedPhotoWithUrlSchema,
} from "@/modules/catalog/schemas";
import { saveProductDescriptionAction } from "@/modules/offers/actions";
import { useSaveAction } from "@/modules/offers/components/useSaveAction";
import PhotosReorder from "../PhotosReorder";
import DescriptionRow from "./DescriptionRow";
import DescriptionVariablesList from "./DescriptionVariablesList";
import ImportProductDescription from "./ImportProductDescription";

export interface DescriptionFormValues {
  description: Description;
  selectedRow: number;
  reorderedPhotos: EditedPhotoWithUrl[];
}

export const EditProductDescriptionForm = ({
  oldDescription,
  oldPhotos,
  isDone,
}: {
  oldDescription: Description | undefined;
  oldPhotos: EditedPhotoWithUrl[];
  isDone?: boolean;
}) => {
  const form = useForm<DescriptionFormValues>({
    resolver: zodResolver(
      z.object({
        description: DescriptionSchema,
        selectedRow: z.number(),
        reorderedPhotos: z.array(EditedPhotoWithUrlSchema),
      }),
    ),
    defaultValues: {
      description: oldDescription ?? [
        {
          elementsTypes: ["image", "text"],
          elements: [{ image: "" }, { content: "" }],
        },
      ],
      selectedRow: 0,
      reorderedPhotos: oldPhotos,
    },
  });

  const descriptionRows = useFieldArray({
    control: form.control,
    name: "description",
  });

  const { showDialog } = useConfirmDialog();
  const { showToast } = useToast();
  const runAction = useSaveAction();
  const router = useRouter();
  const handleReject = async (e: FormEvent) => {
    e.preventDefault();

    showDialog({
      message: "Czy na pewno chcesz odrzucić zmiany?",
      description: "Ta operacja jest nieodwracalna.",
      onConfirm: async () => {
        router.back();
        showToast("Zmiany zostały odrzucone.", "default");
      },
    });
  };

  const { id } = useParams<{ id: string }>();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const data: DescriptionFormValues = form.getValues();
    const newEditedPhotos = data.reorderedPhotos.map((photo) => ({
      colorVariantName: photo.colorVariantName || "",
      filePath: photo.filePath || "",
      ...(photo.isAiCoCreated ? { isAiCoCreated: true as const } : {}),
    }));
    try {
      DescriptionSchema.parse(data.description);
      z.array(EditedPhotoSchema).parse(newEditedPhotos);
    } catch (error) {
      showToast(`Wystąpił błąd walidacji danych: ${error}`, "error");
      return;
    }

    const saved = await runAction(
      saveProductDescriptionAction({
        productId: id,
        description: data.description,
        photos: newEditedPhotos,
      }),
    );
    if (!saved) return;
    if (!saved.hasWarnings) {
      showToast("Opis został pomyślnie edytowany.", "success");
    }
    router.push(
      isDone
        ? "/admin-panel/products"
        : "/admin-panel/create-products/description",
    );
  };

  const updateDescriptionRows = (description: Description) => {
    descriptionRows.replace(description);
  };

  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name={"reorderedPhotos" as const}
        render={({ field }) => (
          <PhotosReorder photos={field.value} setPhotos={field.onChange} />
        )}
      />

      <FormField
        control={form.control}
        name={"description" as const}
        render={() => (
          <ImportProductDescription
            setDescription={(description: Description) => {
              updateDescriptionRows(description);
            }}
          />
        )}
      />

      <DescriptionVariablesList />

      <h3 className="font-bold mb-2">Edytuj opis</h3>
      {descriptionRows.fields.map((row, rowIndex) => (
        <DescriptionRow
          key={row.id}
          index={rowIndex}
          onDeleteRow={() => descriptionRows.remove(rowIndex)}
          moveRow={(from, to) => descriptionRows.move(from, to)}
          totalRows={descriptionRows.fields.length}
        />
      ))}

      <Button
        type="button"
        onClick={() => {
          descriptionRows.append({
            elementsTypes: ["image", "text"],
            elements: [{ image: "" }, { content: "" }],
          });

          form.setValue("selectedRow", descriptionRows.fields.length);
        }}
        className="mb-4"
      >
        Dodaj wiersz
      </Button>

      <div className="flex gap-4 mt-8">
        <Button type="button" onClick={handleSubmit} className="w-fit">
          Zapisz
        </Button>
        <Button
          type="button"
          onClick={handleReject}
          className="w-fit"
          variant="destructive"
        >
          Odrzuć
        </Button>
      </div>
    </Form>
  );
};
