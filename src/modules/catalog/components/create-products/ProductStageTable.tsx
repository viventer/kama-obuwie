"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import type {
  ColumnName,
  TableAction,
} from "@/components/admin/data-table/columns";
import { DataTable } from "@/components/admin/data-table/DataTable";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/useRunAction";
import { useSaveAction } from "@/hooks/useSaveAction";
import { useToast } from "@/hooks/useToast";
import {
  deleteProductAction,
  moveProductStageAction,
} from "@/modules/catalog/actions";
import {
  DescriptionSchema,
  type ProductCreationStage,
  ProductCreationStages,
  type ProductWithId,
} from "@/modules/catalog/schemas";
import { createOfferDraftAction } from "@/modules/offers/actions";
import { useProductTypeContext } from "../ProductsTypeContext";

const PATH = "/admin-panel/create-products";
const CANNOT_MOVE = "Nie można przenieść produktu";
const MISSING_PARAMETERS = `${CANNOT_MOVE}. Uzupełnij wszystkie wymagane parametry.`;
const MISSING_PHOTOS = `${CANNOT_MOVE}, ponieważ nie ma dodanych zdjęć.`;

type ProductRow = ProductWithId & { isReady: boolean };

const ACCESSORY_COLUMNS: ColumnName<ProductRow>[] = [
  { attributeName: "brand", displayName: "Marka" },
  { attributeName: "manufacturerCode", displayName: "Kod producenta" },
  { attributeName: "purchasePrice", displayName: "Cena zakupu" },
];
const SHOE_COLUMNS: ColumnName<ProductRow>[] = [
  ...ACCESSORY_COLUMNS,
  { attributeName: "colorVariants", displayName: "Warianty" },
];

type StageAction =
  | "next"
  | "back"
  | "edit"
  | "delete"
  | "createOffer"
  | "viewData";

type MenuItem = { name: string; onClick: (product: ProductWithId) => void };

type Stage = {
  /** The menu of a row, in this order. */
  actions: StageAction[];
  edit?: { name: string; path: string };
  /** Why the product cannot go to the next stage, or null when it can. */
  findProblem?: (product: ProductWithId) => string | null;
  /** Marks every row as ready or not. */
  showsReadiness?: boolean;
};

const STAGES: Record<Exclude<ProductCreationStage, "done">, Stage> = {
  new: {
    actions: ["next", "edit", "delete"],
    edit: { name: "Edytuj", path: "new" },
    findProblem: (product) =>
      hasBasicData(product) ? null : MISSING_PARAMETERS,
    showsReadiness: true,
  },
  photos: {
    actions: ["next", "back", "edit"],
    edit: { name: "Dodaj zdjęcia", path: "photos" },
    findProblem: ({ rawPhotos }) => (rawPhotos?.length ? null : MISSING_PHOTOS),
    showsReadiness: true,
  },
  photosEdit: {
    actions: ["next", "back", "edit"],
    edit: { name: "Dodaj zdjęcia", path: "photos-edit" },
    findProblem: ({ editedPhotos }) =>
      editedPhotos?.length ? null : MISSING_PHOTOS,
    showsReadiness: true,
  },
  parameters: {
    actions: ["next", "edit", "back", "viewData"],
    edit: { name: "Uzupełnij parametry", path: "parameters" },
    findProblem: (product) =>
      hasRequiredParameters(product) ? null : MISSING_PARAMETERS,
    showsReadiness: true,
  },
  description: {
    actions: ["next", "edit", "back", "viewData"],
    edit: { name: "Utwórz opis", path: "description" },
    findProblem: findDescriptionProblem,
  },
  postOffer: { actions: ["createOffer", "back", "viewData"] },
};

/** The products of one stage of the creation flow. The order of the stages is `ProductCreationStages`. */
export default function ProductStageTable({
  data,
  stage,
}: {
  data: ProductWithId[];
  stage: keyof typeof STAGES;
}) {
  const { actions, edit, findProblem, showsReadiness } = STAGES[stage];
  const { productType } = useProductTypeContext();
  const router = useRouter();
  const { showToast } = useToast();
  const { showDialog } = useConfirmDialog();
  const run = useRunAction();
  const runWithLoader = useSaveAction();

  // A new array takes the table back to the first page, so it is kept between renders.
  const rows = useMemo(
    () =>
      data
        .filter((product) => product.productType === productType)
        .map((product) => ({
          ...product,
          isReady: !findProblem?.(product),
        })),
    [data, productType, findProblem],
  );

  const move = async (id: string, step: 1 | -1) => {
    const target =
      ProductCreationStages[ProductCreationStages.indexOf(stage) + step];
    const action = moveProductStageAction({ id, stage: target });
    const moved =
      stage === "postOffer"
        ? await runWithLoader(action)
        : await run(action, CANNOT_MOVE);
    if (!moved) return;
    showToast(
      `Produkt został przeniesiony do ${step === 1 ? "kolejnego" : "poprzedniego"} etapu.`,
      "success",
    );
  };

  const deleteProduct = (id: string) =>
    showDialog({
      message: "Czy na pewno chcesz usunąć ten produkt?",
      description: "Ta operacja jest nieodwracalna.",
      onConfirm: async () => {
        const deleted = await run(
          deleteProductAction({ id }),
          "Nie udało się usunąć produktu",
        );
        if (deleted) showToast("Produkt został usunięty", "success");
      },
    });

  const createOffer = async (productId: string) => {
    const draft = await runWithLoader(createOfferDraftAction({ productId }));
    if (!draft) return;
    router.push(`/admin-panel/offers/create/${draft.data.offerId}`);
    if (draft.data.isNew) {
      showToast("Szkic oferty został utworzony.", "success");
    }
  };

  const menu: Record<StageAction, MenuItem | undefined> = {
    next: {
      name: "Przenieś dalej",
      onClick: (product) => {
        const problem = findProblem?.(product);
        if (problem) showToast(problem, "error");
        else move(product.id, 1);
      },
    },
    back: {
      name: "Cofnij do poprzedniego etapu",
      onClick: ({ id }) => move(id, -1),
    },
    edit: edit && {
      name: edit.name,
      onClick: ({ id }) => router.push(`${PATH}/${edit.path}/${id}`),
    },
    delete: { name: "Usuń", onClick: ({ id }) => deleteProduct(id) },
    createOffer: {
      name: "Wystaw ofertę",
      onClick: ({ id }) => createOffer(id),
    },
    viewData: {
      name: "Zobacz dane",
      onClick: ({ id }) => {
        window.open(
          `${PATH}/product-data/${id}`,
          "_blank",
          "noopener,noreferrer",
        );
      },
    },
  };
  const tableActions: TableAction[] = actions
    .map((action) => menu[action])
    .filter((item) => item !== undefined)
    .map(({ name, onClick }) => ({
      name,
      onClick: (id) => {
        const product = rows.find((row) => row.id === id);
        if (product) onClick(product);
      },
    }));

  return (
    <>
      {stage === "new" && (
        <Button onClick={() => router.push(`${PATH}/new/form`)}>
          Utwórz nowy
        </Button>
      )}
      <DataTable
        data={rows}
        columnNames={
          productType === "obuwie" ? SHOE_COLUMNS : ACCESSORY_COLUMNS
        }
        actions={tableActions}
        searchPlaceholder="Szukaj produktu"
        searchColumns={["brand", "manufacturerCode"]}
        hasImages={true}
        imageAttribute="samplePhoto"
        isReadyAttribute={showsReadiness ? "isReady" : undefined}
      />
    </>
  );
}

function hasBasicData(product: ProductWithId): boolean {
  const hasColorVariant = Boolean(
    product.colorVariants?.length && product.colorVariants[0].color !== "",
  );
  return (
    product.manufacturerCode.length >= 3 &&
    (product.productType === "akcesoria" || hasColorVariant) &&
    product.purchasePrice > 0 &&
    product.suggestedPrice > 0
  );
}

function hasRequiredParameters({ parameters }: ProductWithId): boolean {
  if (!parameters?.required) return Boolean(parameters?.optional);
  return Object.values(parameters.required).every((value) =>
    Array.isArray(value)
      ? value.length > 0
      : value !== null && value !== undefined && value !== "",
  );
}

function findDescriptionProblem({ description }: ProductWithId): string | null {
  if (!description?.length) return `${CANNOT_MOVE}, ponieważ nie ma opisu.`;
  try {
    DescriptionSchema.parse(description);
    return null;
  } catch (error) {
    return `${CANNOT_MOVE}: ${error}`;
  }
}
