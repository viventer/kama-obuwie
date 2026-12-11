"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useSaveAction } from "@/hooks/useSaveAction";
import { useToast } from "@/hooks/useToast";
import MultipleSearchSelect from "@/modules/catalog/components/form/MultipleSearchSelect";
import ImageUploader from "@/modules/catalog/components/uploaders/ImageUploader";
import { availableProductFeatures } from "@/modules/catalog/constants";
import type {
  Product,
  ProductWithId,
  RangeSize,
} from "@/modules/catalog/schemas";
import { saveProductParametersAction } from "@/modules/offers/actions";
import type { OfferOption } from "@/modules/offers/schemas";
import AddColorVariants from "../AddColorVariants";
import CategorySelector from "../categories/CategorySelector";
import MatchingCategoriesSelector from "../categories/MatchingCategoriesSelector";
import RootCategorySelector from "../categories/RootCategorySelector";
import TextEditor from "../description/TextEditor";
import { useProductTypeContext } from "../ProductsTypeContext";
import SizingTableSelector from "../sizing-tables/SizingTableSelector";
import AllegroParametersSection from "./AllegroParametersSection";
import RangeSizesFormItem, { RangeSizeString } from "./RangeSizesFormItem";
import ResponsibleProducerSelector from "./ResponsibleProducerSelector";

type ProductParametersFormData = Omit<Product, "rangeSizes"> & {
  rangeSizes: RangeSizeString[];
};

export default function EditProductParametersForm({
  oldData,
  initialAllegroCategoryId,
  responsibleProducers,
}: {
  oldData: ProductWithId;
  initialAllegroCategoryId: string | undefined;
  responsibleProducers: OfferOption[];
}) {
  const { productType, setProductType } = useProductTypeContext();
  const { showToast } = useToast();
  const runAction = useSaveAction();
  const router = useRouter();
  const isDone = oldData.creationStage === "done";

  useEffect(() => {
    setProductType(oldData.productType);
  }, [oldData]);

  const form = useForm<ProductParametersFormData>({
    defaultValues: {
      brand: oldData.brand || "",
      manufacturerCode: oldData.manufacturerCode || "",
      purchasePrice: oldData.purchasePrice || 0,
      suggestedPrice: oldData.suggestedPrice || 0,
      colorVariants: oldData.colorVariants || [],
      samplePhoto: oldData.samplePhoto || "",
      creationStage: oldData.creationStage || "new",
      productType: productType,
      warrantyPeriod: oldData.warrantyPeriod || 0,
      categoryId: oldData.categoryId,
      sizingTableId: oldData.sizingTableId || "",
      parameters: oldData?.parameters
        ? {
            required: oldData.parameters.required || {},
            optional: oldData.parameters.optional || {},
          }
        : { required: {}, optional: {} },
      rootCategory: oldData.rootCategory,
      rangeSizes: oldData.rangeSizes
        ? oldData.rangeSizes.map((rs) => ({
            from: String(rs.from),
            to: String(rs.to),
          }))
        : [{ from: "0", to: "0" }],
      matchingCategoriesIds: oldData.matchingCategoriesIds || [],
      features: oldData.features || [],
      otherInfo: oldData.otherInfo || "",
      responsibleProducer: oldData.responsibleProducer || {},
    },
    mode: "onSubmit",
  });

  const categoryId = form.watch("categoryId");
  const rootCategory = form.watch("rootCategory");
  const [allegroCategoryId, setAllegroCategoryId] = useState(
    initialAllegroCategoryId,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const data = form.getValues();
    const purchasePriceNum = Number(data.purchasePrice);
    const suggestedPriceNum = Number(data.suggestedPrice);
    const warrantyPeriodNum = Number(data.warrantyPeriod);

    const rangeSizesNum: RangeSize[] = (data.rangeSizes || []).map((rs) => ({
      from: Number(rs.from),
      to: Number(rs.to),
    }));

    const payload: Product = {
      ...data,
      purchasePrice: purchasePriceNum,
      suggestedPrice: suggestedPriceNum,
      warrantyPeriod: warrantyPeriodNum,
      productType,
      rangeSizes: rangeSizesNum,
    };

    const hasValidColorVariants =
      productType !== "obuwie" ||
      (data.colorVariants &&
        data.colorVariants.length > 0 &&
        data.colorVariants[0]?.color !== "");
    const pricesValid =
      purchasePriceNum > 0 && suggestedPriceNum > purchasePriceNum;
    const warrantyPeriodValid = warrantyPeriodNum >= 0;

    const isValid = await form.trigger();

    if (
      !isValid ||
      !hasValidColorVariants ||
      !pricesValid ||
      !warrantyPeriodValid
    ) {
      showToast("W formularzu występują błędy.", "error");
      return;
    }

    const saved = await runAction(
      saveProductParametersAction({ productId: oldData.id, product: payload }),
    );
    if (!saved) return;
    if (!saved.hasWarnings) {
      showToast("Parametry zostały zaaktualizowane.", "success");
    }
    router.push(
      isDone
        ? "/admin-panel/products"
        : "/admin-panel/create-products/parameters",
    );
  };

  const { showDialog } = useConfirmDialog();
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

  return (
    <div className="flex flex-col gap-4">
      <Form {...form}>
        <FormField
          rules={{ required: "Zdjęcie poglądowe jest wymagane" }}
          control={form.control}
          disabled={isDone}
          name="samplePhoto"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Zdjęcie poglądowe</FormLabel>
              <FormControl>
                <ImageUploader
                  filePath={field.value || ""}
                  setFilePath={field.onChange}
                  folderPath={`products/sample-photos/${productType}`}
                  disabled={isDone}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="brand"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Marka</FormLabel>
              <FormControl>
                <Input type="text" {...field} />
              </FormControl>
            </FormItem>
          )}
        />
        <ResponsibleProducerSelector
          producers={responsibleProducers}
          disabled={isDone}
        />
        <FormField
          control={form.control}
          rules={{ required: "Kod producenta jest wymagany." }}
          name="manufacturerCode"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Kod producenta</FormLabel>
              <FormControl>
                <Input type="text" {...field} />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="purchasePrice"
          rules={{ required: "Cena zakupu jest wymagana." }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Cena zakupu</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={0}
                  value={field.value}
                  onChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="suggestedPrice"
          rules={{ required: "Sugerowana cena jest wymagana." }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Sugerowana cena sprzedaży</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={0}
                  value={field.value}
                  onChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />
        {productType === "obuwie" && !isDone ? (
          <>
            <FormField
              control={form.control}
              name="colorVariants"
              rules={{
                required:
                  "Przynajmniej jeden wariant kolorystyczny jest wymagany.",
              }}
              render={({ field }) => (
                <AddColorVariants
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <FormField
              control={form.control}
              name="sizingTableId"
              rules={{
                required: "Tabela rozmiarów jest wymagana.",
              }}
              render={({ field }) => (
                <SizingTableSelector
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </>
        ) : productType === "akcesoria" ? (
          <FormField
            control={form.control}
            name="rangeSizes"
            rules={{
              required: "Co najmniej jeden zakres jest wymagany",
              validate: {
                atLeastOne: (val) =>
                  (Array.isArray(val) && val.length > 0) ||
                  "Musisz dodać przynajmniej jeden zakres",
                fromLessThanTo: (val) =>
                  val.every((r) => Number(r.from) < Number(r.to)) ||
                  "W każdym zakresie `from` musi być mniejsze niż `to`",
                allIntegers: (val) =>
                  val.every(
                    (r) =>
                      Number.isInteger(Number(r.from)) &&
                      Number.isInteger(Number(r.to)),
                  ) || "Wszystkie wartości muszą być liczbami całkowitymi",
                minGreaterThanTen: (val) =>
                  val.every((r) => Number(r.from) > 10 && Number(r.to) > 10) ||
                  "`from` i `to` muszą być większe niż 10",
              },
            }}
            render={({ field }) => (
              <RangeSizesFormItem
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        ) : (
          <></>
        )}
        <FormField
          control={form.control}
          name="warrantyPeriod"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Okres gwarancji</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={0}
                  value={field.value}
                  onChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="rootCategory"
          rules={{
            required: "Kategoria główna jest wymagana.",
          }}
          render={({ field }) => (
            <RootCategorySelector
              value={field.value}
              onChange={field.onChange}
              disabled={isDone}
            />
          )}
        />
        <FormField
          control={form.control}
          name="categoryId"
          rules={{
            required: "Kategoria jest wymagana.",
          }}
          render={({ field }) => (
            <CategorySelector
              value={field.value}
              onChange={field.onChange}
              rootCategory={rootCategory}
              setAllegroCategoryId={setAllegroCategoryId}
              disabled={isDone}
            />
          )}
        />

        <FormField
          control={form.control}
          name="matchingCategoriesIds"
          render={({ field }) => (
            <MatchingCategoriesSelector
              value={field.value as string[]}
              onChange={field.onChange}
              rootCategory={rootCategory}
              mainCategoryId={categoryId}
            />
          )}
        />

        <FormField
          control={form.control}
          name="features"
          rules={{
            required: "Cechy produktu są wymagane.",
          }}
          render={({ field }) => (
            <MultipleSearchSelect
              label="Cechy produktu"
              value={field.value as string[]}
              onChange={field.onChange}
              options={availableProductFeatures.map((feature) => ({
                label: feature,
                value: feature,
              }))}
              placeholder="Wybierz cechy produktu"
            />
          )}
        />

        <FormField
          control={form.control}
          name="otherInfo"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Inne informacje</FormLabel>
              <FormControl>
                <TextEditor
                  value={field.value as string}
                  onChange={field.onChange}
                  className="md:w-full"
                />
              </FormControl>
            </FormItem>
          )}
        />

        <AllegroParametersSection allegroCategoryId={allegroCategoryId} />

        <div className="flex mt-8 gap-4">
          <Button onClick={handleSubmit} className="w-fit">
            Zapisz
          </Button>
          <Button
            onClick={handleReject}
            className="w-fit"
            variant="destructive"
          >
            Odrzuć
          </Button>
        </div>
      </Form>
    </div>
  );
}
