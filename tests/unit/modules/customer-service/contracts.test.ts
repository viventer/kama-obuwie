import { expect, it } from "vitest";
import {
  allThreadViews,
  pageScenes,
  templatesScenes,
} from "@/modules/customer-service/fixtures";
import {
  claimSubjectKey,
  isSubjectKeyOf,
  replySubjectKey,
  threadIdOf,
  threadRefOf,
} from "@/modules/customer-service/proposalKeys";
import {
  ReplyOutputSchema,
  type ReplyTemplate,
  ReplyTemplateSchema,
} from "@/modules/customer-service/schemas";
import { variantTextProblem } from "@/modules/customer-service/templateFields";

const template = (tabs: ReplyTemplate["tabs"], text: string) => ({
  name: "Dostępność rozmiaru",
  tabs,
  description: "Pytanie o rozmiar.",
  variants: [
    {
      id: "E1",
      name: "Rozmiar dostępny",
      text,
      selection: "DATA",
      rule: "SIZE_IN_STOCK",
      claim: null,
      updatedBy: "user-1",
      updatedAt: "2026-12-14T09:21:00.000Z",
    },
  ],
  updatedBy: "user-1",
  updatedAt: "2026-12-14T09:21:00.000Z",
});

// K15
it("refuses a template with a field that its tabs do not have", () => {
  const problem = (tabs: ReplyTemplate["tabs"], text: string) => {
    const { success, error } = ReplyTemplateSchema.safeParse(
      template(tabs, text),
    );
    return success ? null : error.issues[0].message;
  };
  const advice =
    "Usuń je albo wstaw pole z listy poniżej. Bez tego nie zapiszemy.";

  expect(problem(["MESSAGES"], "Rozmiar {rozmiar} jest {stan_rozmiaru}.")).toBe(
    null,
  );
  expect(problem(["MESSAGES"], "Dostawa: {dostepny_od}.")).toBe(
    `Nieznane pole {dostepny_od}. ${advice}`,
  );
  // A field of only one of the tabs.
  expect(problem(["MESSAGES", "DISPUTES"], "Jest {stan_rozmiaru}.")).toBe(
    `Pole {stan_rozmiaru} nie działa we wszystkich zakładkach szablonu (Wiadomości, Dyskusje). ${advice}`,
  );
  // Names that differ from a field only in spaces or letter size would stay in the message.
  expect(problem(["MESSAGES"], "{ rozmiar } {Rozmiar}")).toContain(
    "Nieznane pole { rozmiar }, {Rozmiar}.",
  );
  expect(problem(["MESSAGES"], " ")).toBe("Wpisz tekst wariantu.");
});

// K22, K23
it("gives every message and every choice in a claim its own key", () => {
  const thread = { source: "MESSAGING", allegroId: "aB3_x=" } as const;
  const refund = {
    resolution: "REFUND",
    partialAmount: null,
    returnMethod: "RETURN_NOT_REQUIRED",
    template: "C",
  } as const;
  const partial = { ...refund, resolution: "PARTIAL_REFUND" } as const;
  const keys = [
    replySubjectKey(thread, "m1"),
    replySubjectKey(thread, "m2"),
    replySubjectKey({ ...thread, allegroId: "aB3-x=" }, "m1"),
    claimSubjectKey(thread, refund),
    claimSubjectKey(thread, { ...refund, returnMethod: null }),
    claimSubjectKey(thread, { ...partial, partialAmount: 5000 }),
    claimSubjectKey(thread, { ...partial, partialAmount: 6000 }),
  ];
  expect(new Set(keys).size).toBe(keys.length);
  for (const key of keys) expect(key).toMatch(/^[A-Za-z0-9_-]{1,200}$/);
});

it("gives back the thread of a document id", () => {
  for (const ref of [
    { source: "MESSAGING", allegroId: "aB3-x9" },
    { source: "MESSAGING", allegroId: "_5f_a=b_" },
    { source: "ISSUES", allegroId: "c1f0e1d2-0000-4000-8000-000000000000" },
    { source: "ISSUES", allegroId: "żółw/ą ę_" },
  ] as const)
    expect(threadRefOf(threadIdOf(ref))).toEqual(ref);
});

it("accepts only the proposal keys of the same thread", () => {
  const thread = { source: "MESSAGING", allegroId: "a" } as const;
  const choices = {
    resolution: "REFUND",
    partialAmount: null,
    returnMethod: null,
    template: "C",
  } as const;
  const keysOf = (ref: Parameters<typeof replySubjectKey>[0]) => [
    replySubjectKey(ref, "older"),
    claimSubjectKey(ref, choices),
  ];
  for (const key of keysOf(thread))
    expect(isSubjectKeyOf(thread, key)).toBe(true);
  // Ids that begin with the same characters, also after the encoding, and the other API.
  for (const other of [
    { ...thread, allegroId: "a=b" },
    { ...thread, allegroId: "a_m_b" },
    { ...thread, allegroId: "ab" },
    { ...thread, source: "ISSUES" as const },
  ])
    for (const key of keysOf(other))
      expect(isSubjectKeyOf(thread, key), key).toBe(false);
});

it("has fixtures that fit the contract", () => {
  expect(new Set(allThreadViews.map(({ row }) => row.id)).size).toBe(20);
  for (const [name, { proposal }] of Object.entries(pageScenes))
    for (const { output } of proposal?.versions ?? [])
      expect(ReplyOutputSchema.parse(output), name).toEqual(output);
  for (const { tabs, variants } of templatesScenes.list.templates)
    for (const { id, text } of variants)
      expect(variantTextProblem(text, tabs), id).toBe(null);
});
