import { describe, expect, it, vi } from "vitest";
import { parametersTask } from "@/modules/drafts/server/parametersAi";
import { buildTaskMessage } from "@/server/ai/task";
import { expectPromptSnapshot } from "../../../support/aiPrompts";

// The task lives next to the server code of F2, whose imports start the Firebase SDK. It gets a project that does not
// exist and a key made here; the test calls nothing.
await vi.hoisted(async () => {
  const { generateKeyPairSync } = await import("node:crypto");
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  Object.assign(process.env, {
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-unit",
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-unit.appspot.com",
    FIREBASE_CLIENT_EMAIL: "unit@demo-unit.iam.gserviceaccount.com",
    FIREBASE_PRIVATE_KEY: privateKey,
  });
});

describe("the prompt of F2.parameters", () => {
  it("is the saved one", () => {
    expectPromptSnapshot(parametersTask, {
      brand: "Lavora",
      manufacturerCode: "14452",
      colors: ["biały", "czarny"],
      category: "Sneakersy",
      fields: [
        {
          id: "2",
          name: "Zapięcie",
          multiple: false,
          askOnly: false,
          values: ["sznurowane", "rzep"],
        },
        {
          id: "3",
          name: "Materiał zewnętrzny",
          multiple: true,
          askOnly: true,
          values: ["skóra", "tkanina"],
        },
      ],
      known: [{ name: "Płeć", value: "kobieta" }],
      withFeatures: true,
      images: ["drafts/photo/thumb.jpg"],
    });
  });

  it("has no brand line when the brand is empty", () => {
    const { prompt } = buildTaskMessage(parametersTask, {
      brand: "",
      manufacturerCode: "14452",
      colors: ["biały"],
      category: "Sneakersy",
      fields: [],
      known: [],
      withFeatures: false,
      images: [],
    });
    expect(prompt).not.toContain("Marka:");
    expect(prompt).toContain("Kod producenta: 14452");
  });
});
