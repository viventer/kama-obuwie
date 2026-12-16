import { generateKeyPairSync } from "node:crypto";
import { describe, it, vi } from "vitest";
import { expectPromptSnapshot } from "../../../support/aiPrompts";

/**
 * The task lives with its server code, which starts Firebase when imported. A demo project and a key made here are
 * enough for that; the emulator hosts of the unit layer stay closed.
 */
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "demo-unit");
vi.stubEnv("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET", "demo-unit.appspot.com");
vi.stubEnv("FIREBASE_CLIENT_EMAIL", "test@demo-unit.iam.gserviceaccount.com");
vi.stubEnv("FIREBASE_PRIVATE_KEY", privateKey);
const { titlesTask } = await import("@/modules/drafts/server/service");

describe("AI titles", () => {
  it("sends the saved prompt of its version", () => {
    expectPromptSnapshot(titlesTask, {
      category: "Botki damskie",
      brand: "Torven",
      mentionBrand: false,
      color: "czarny",
      mentionColor: true,
      facts: [
        { name: "Materiał zewnętrzny", value: "skóra ekologiczna" },
        { name: "Cechy", value: "ocieplane" },
      ],
      patternTitle: "BOTKI DAMSKIE Ocieplane Eleganckie Na Obcasie Białe",
      similarTitles: ["BOTKI DAMSKIE Ocieplane Eleganckie Wysokie Czarne"],
      minLength: 60,
      maxLength: 69,
      instruction: null,
      images: ["drafts/photo-1/thumb.jpg"],
    });
  });
});
