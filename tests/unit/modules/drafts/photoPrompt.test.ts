import { describe, it } from "vitest";
import type { PhotoInput } from "@/modules/drafts/photoProposal";
import {
  inUseTask,
  sameShotTask,
  scenesTask,
  thumbnailTask,
} from "@/modules/drafts/server/photoTasks";
import { expectPromptSnapshot } from "../../../support/aiPrompts";

const SHOE = "śniegowce damskie, EU 36–41";
const IMAGES = [
  "drafts/photo-1/thumb.jpg",
  "drafts/photo-2/thumb.jpg",
  "drafts/photo-3/thumb.jpg",
];

const input = (
  request: Partial<PhotoInput["request"]>,
  baseImage: string | null = null,
): PhotoInput => ({
  request: {
    photoIds: ["photo-1", "photo-2", "photo-3"],
    shoe: SHOE,
    scene: "",
    format: "square",
    basePhotoId: null,
    ...request,
  },
  images: baseImage ? [baseImage, ...IMAGES] : IMAGES,
  baseImage,
});

describe("AI photos", () => {
  it("sends the saved prompt of the version of every task", () => {
    expectPromptSnapshot(thumbnailTask, input({}));
    expectPromptSnapshot(
      inUseTask,
      input({
        scene: "Spacer po ośnieżonym parku, kobieta stoi przy ławce.",
        format: "portrait",
      }),
    );
    expectPromptSnapshot(
      sameShotTask,
      input({ basePhotoId: "ai-base" }, "drafts/ai-base/versions/ai.jpg"),
    );
    expectPromptSnapshot(scenesTask, {
      shoe: SHOE,
      images: IMAGES,
      today: "18 grudnia 2026",
    });
  });
});
