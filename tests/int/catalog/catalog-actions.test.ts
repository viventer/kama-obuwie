import { beforeEach, expect, it, vi } from "vitest";
import {
  deleteCategoryAction,
  deleteSizingTableAction,
  moveProductStageAction,
  putSizingTableAction,
  saveSizingTableAction,
} from "@/modules/catalog/actions";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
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

it("a new sizing table Allegro refused, or whose answer got lost, exists once there after a repeat", async () => {
  await connectFakeAllegro();
  const table = buildSizingTable();
  const put = () =>
    asAdmin(() => putSizingTableAction({ id: "new-table", data: table }));
  const stored = async () =>
    (await getDocumentFromAdminDB("sizingTables", "new-table")).data;

  fake.mode.allegroSizingTable = "reject";
  expect(await put()).toMatchObject({
    ok: true,
    data: { warnings: [expect.stringContaining("Odmowa")] },
  });
  fake.mode.allegroSizingTable = "lost";
  expect(await put()).toMatchObject({
    ok: true,
    data: { warnings: [expect.any(String)] },
  });
  expect(await stored()).toMatchObject({ name: table.name });
  expect(await stored()).not.toHaveProperty("allegroId");
  expect(fake.sizingTables.size).toBe(1);

  fake.mode.allegroSizingTable = "ok";
  expect(await put()).toMatchObject({ ok: true, data: { warnings: [] } });
  const [allegroId, ...others] = fake.sizingTables.keys();
  expect(others).toEqual([]);
  expect(await stored()).toMatchObject({ allegroId });
});
