import { describe, expect, it, vi } from "vitest";
import { ReplyTemplateSchema } from "@/modules/customer-service/schemas";
import { replyDataOf } from "@/modules/customer-service/server/reply-fields";
import { claimInputOf } from "@/modules/customer-service/server/reply-input";
import { SEED_TEMPLATES } from "@/modules/customer-service/server/reply-texts";
import { claimTask } from "@/modules/customer-service/tasks/claim";
import { checkReply, replyTask } from "@/modules/customer-service/tasks/reply";
import { buildTaskMessage } from "@/server/ai/task";
import { expectPromptSnapshot } from "../../../support/aiPrompts";
import {
  DATA,
  inputOf,
  message,
  template,
} from "../../../support/replyFixtures";

vi.mock("@/modules/customer-service/server/reply-result", () => ({
  applyReplyResult: vi.fn(),
}));

describe("prompts of F10 (K15 of F0)", () => {
  it("sends the saved prompt of the reply in its version", () => {
    expectPromptSnapshot(
      replyTask,
      inputOf({
        tab: "MESSAGES",
        messages: [
          message("BUYER", "Dzień dobry, czy jest rozmiar 40?", 1),
          message("US", "Dzień dobry, sprawdzamy.", 2),
          message("BUYER", "Kupiłam wcześniej 38, ale jest za ciasny.", 3),
        ],
        answers: [{ question: "Który rozmiar?", answer: "40" }],
        currentText: "Dzień dobry,\n\nSprawdzamy.",
      }),
    );
  });

  it("sends the saved prompt of the message of a claim in its version", () => {
    const choices = {
      resolution: "REFUND",
      returnMethod: "RETURN_ALLEGRO_FREE_RETURN",
      partialAmount: null,
      template: "D",
    } as const;
    const data = replyDataOf(
      { offer: null, order: null, claim: null },
      { partialAmount: null, returnMethod: choices.returnMethod },
    );
    const input = claimInputOf({
      topic: "Pęknięta podeszwa",
      messages: [message("BUYER", "Podeszwa pękła po tygodniu.")],
      buyerFirstName: null,
      data: {
        ...data,
        claim: {
          decisionDay: "2026-12-20",
          itemValue: 18999,
          itemSize: "38",
          partialAmount: null,
          returnMethod: choices.returnMethod,
        },
      },
      template: template("D"),
      choices,
      currentText: null,
    });
    if (!input) throw new Error("no variant");
    expectPromptSnapshot(claimTask, input);
  });

  it("puts no value of the data into the system message, so the rules stay the same for every thread", () => {
    const { system } = buildTaskMessage(replyTask, inputOf());
    expect(system).not.toMatch(/\d+,\d\d zł/);
    expect(system).toContain("Informacje o firmie");
  });

  it("says that nothing about the company is known when the owner has not typed it", () => {
    const { system } = buildTaskMessage(replyTask, inputOf());
    expect(system).toMatch(/brak/i);
  });

  it("tells the model to ask, not to guess, when the data lack a value of the chosen variant", () => {
    const input = inputOf({
      data: { ...DATA, total: null, refunds: null, refundState: null },
      chosen: { templateId: "A", variantId: "A2" },
    });
    const { prompt } = buildTaskMessage(replyTask, input);
    expect(prompt).toContain("{kwota_do_zwrotu}");
    expect(prompt).toMatch(
      /Danych nie ma dla pól \{kwota_do_zwrotu\}.*QUESTIONS/,
    );
    // And the check refuses a text that left the field.
    expect(
      checkReply(
        {
          answer: {
            kind: "REPLY",
            templateId: "A",
            variantId: "A2",
            size: null,
            text: "Zwrócimy {kwota_do_zwrotu}.",
            note: "",
          },
        },
        input,
      ),
    ).toMatch(/field is left/);
  });
});

describe("the templates of the seed", () => {
  it.each(SEED_TEMPLATES.map((seed) => [seed.id, seed] as const))(
    "template %s is valid for the schema (K15)",
    (_id, { id: _ignored, variants, ...rest }) => {
      const parsed = ReplyTemplateSchema.safeParse({
        ...rest,
        variants: variants.map((variant) => ({
          ...variant,
          updatedBy: "system",
          updatedAt: "2026-12-01T10:00:00.000Z",
        })),
        updatedBy: "system",
        updatedAt: "2026-12-01T10:00:00.000Z",
      });
      expect(parsed.error?.issues ?? []).toEqual([]);
    },
  );

  it("has the templates A to F, and each variant of a rule names a rule", () => {
    expect(SEED_TEMPLATES.map(({ id }) => id)).toEqual([
      "A",
      "B",
      "C",
      "D",
      "E",
      "F",
    ]);
    for (const { variants } of SEED_TEMPLATES)
      for (const variant of variants)
        expect(variant.selection === "DATA").toBe(variant.rule !== null);
  });
});
