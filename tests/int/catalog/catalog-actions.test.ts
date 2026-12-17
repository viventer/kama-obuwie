import { beforeEach, expect, it, vi } from "vitest";
import {
  deleteCategoryAction,
  deleteSizingTableAction,
  moveProductStageAction,
  saveCategorySeasonsAction,
  saveSizingTableAction,
  updateCategoryAction,
} from "@/modules/catalog/actions";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { buildCategory, buildSizingTable } from "../../fixtures/category";
import { buildProduct } from "../../fixtures/product";
import {
  seedCategory,
  seedProduct,
  seedSizingTable,
} from "../../fixtures/seed";
import { isolateTests } from "../../support/intTests";
import { asRole } from "../../support/session";

isolateTests();
beforeEach(() => {
  vi.restoreAllMocks();
});

const asAdmin = <T>(call: () => Promise<T>) => asRole("ADMIN", call);

it("a category or a sizing table with products is not deleted, an unused one is", async () => {
  const usedCategory = await seedCategory(buildCategory({ name: "Używana" }));
  const freeCategory = await seedCategory(buildCategory({ name: "Wolna" }));
  const usedTable = await seedSizingTable(buildSizingTable());
  const freeTable = await seedSizingTable(buildSizingTable());
  await seedProduct(
    buildProduct({ categoryId: usedCategory, sizingTableId: usedTable }),
  );

  expect(
    await asAdmin(() => deleteCategoryAction({ id: usedCategory })),
  ).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
  expect(
    await asAdmin(() => deleteSizingTableAction({ id: usedTable })),
  ).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
  expect(
    (await getDocumentFromAdminDB("categories", usedCategory)).data,
  ).not.toBeNull();
  expect(
    (await getDocumentFromAdminDB("sizingTables", usedTable)).data,
  ).not.toBeNull();

  expect(
    await asAdmin(() => deleteCategoryAction({ id: freeCategory })),
  ).toMatchObject({ ok: true });
  expect(
    await asAdmin(() => deleteSizingTableAction({ id: freeTable })),
  ).toMatchObject({ ok: true });
  expect(
    (await getDocumentFromAdminDB("categories", freeCategory)).data,
  ).toBeNull();
  expect(
    (await getDocumentFromAdminDB("sizingTables", freeTable)).data,
  ).toBeNull();
});

it("moving a product to another stage changes only the stage and refuses an unknown product", async () => {
  const id = await seedProduct(
    buildProduct({ creationStage: "photos", manufacturerCode: "MV-1" }),
  );

  const moved = await asAdmin(() =>
    moveProductStageAction({ id, stage: "photosEdit" }),
  );

  expect(moved).toMatchObject({ ok: true });
  expect((await getDocumentFromAdminDB("products", id)).data).toMatchObject({
    creationStage: "photosEdit",
    manufacturerCode: "MV-1",
  });
  expect(
    await asAdmin(() =>
      moveProductStageAction({ id: "missing", stage: "photosEdit" }),
    ),
  ).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
});

it("a sizing table is saved when Allegro refuses it and the panel gets a warning", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const id = await seedSizingTable(buildSizingTable({ name: "Stara" }));

  const result = await asAdmin(() =>
    saveSizingTableAction({
      id,
      data: {
        name: "Nowa",
        insoleLengths: [{ size: "40", insoleLength: 26 }],
        sizingAccuracy: "normalna",
      },
    }),
  );

  expect(result).toMatchObject({
    ok: true,
    data: { warnings: [expect.stringContaining("Allegro jej nie przyjęło")] },
  });
  expect((await getDocumentFromAdminDB("sizingTables", id)).data).toMatchObject(
    { name: "Nowa", insoleLengths: [{ size: "40", insoleLength: 26 }] },
  );
});

it("the seasons of categories are saved together, only for shoes, and stay after an ordinary edit", async () => {
  const boots = await seedCategory(buildCategory({ name: "Botki" }));
  const slippers = await seedCategory(buildCategory({ name: "Kapcie" }));
  const polish = await seedCategory(
    buildCategory({ name: "Pasty", rootCategory: "akcesoria" }),
  );
  const seasonsOf = async (id: string) =>
    (await getDocumentFromAdminDB<{ seasons?: string[] }>("categories", id))
      .data?.seasons;

  for (const [id, code] of [
    [polish, "INVALID"],
    ["missing", "NOT_FOUND"],
  ]) {
    expect(
      await asAdmin(() =>
        saveCategorySeasonsAction({ [boots]: ["zima"], [id]: ["lato"] }),
      ),
      code,
    ).toMatchObject({ ok: false, error: { code } });
  }
  expect(await seasonsOf(boots)).toBeUndefined();

  expect(
    await asAdmin(() =>
      saveCategorySeasonsAction({
        [boots]: ["zima", "jesień"],
        [slippers]: [],
      }),
    ),
  ).toMatchObject({ ok: true });
  expect(await seasonsOf(boots)).toEqual(["jesień", "zima"]);
  expect(await seasonsOf(slippers)).toEqual([]);

  // What the category form sends.
  expect(
    await asAdmin(() =>
      updateCategoryAction({
        id: boots,
        data: {
          name: "Botki nowe",
          rootCategory: "obuwie męskie",
          allegroCategoryId: "0001",
          variantParameters: [],
        },
      }),
    ),
  ).toMatchObject({ ok: true });
  expect(
    (await getDocumentFromAdminDB("categories", boots)).data,
  ).toMatchObject({ name: "Botki nowe", seasons: ["jesień", "zima"] });
});
