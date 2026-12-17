import "server-only";

import { defineAiTask } from "@/server/ai/task";
import {
  PHOTO_SIZES,
  type PhotoInput,
  ScenesAnswerSchema,
  type ScenesInput,
} from "../photoProposal";

/*
 * F5 tasks (spec §7). Contract of wave 0: ids, models, limits, `size` and `record` are fixed. S1 writes `system`
 * (`PHOTOS_FIXED` and `PHOTOS_RULES`, F12 §3) and `build` from wzory-polecen.md, with prompt tests.
 */

const notWritten = (): never => {
  throw new Error("The F5 prompt is not written yet");
};

const photoTask = {
  feature: "F5",
  version: 1,
  model: "photos",
  kind: "image",
  zeroDataRetention: false,
  timeoutMs: 180_000,
  system: "",
  build: (_input: PhotoInput) => notWritten(),
  size: ({ request }: PhotoInput) => PHOTO_SIZES[request.format],
  // The window is made again from it after a refresh (K13), and "Popraw" takes its data (K7).
  record: ({ request }: PhotoInput) => request,
} as const;

export const thumbnailTask = defineAiTask({ ...photoTask, id: "F5.thumbnail" });
export const inUseTask = defineAiTask({ ...photoTask, id: "F5.inUse" });
export const sameShotTask = defineAiTask({ ...photoTask, id: "F5.sameShot" });

export const scenesTask = defineAiTask({
  id: "F5.scenes",
  feature: "F5",
  version: 1,
  model: "photoScenes",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  maxOutputTokens: 2000,
  system: "",
  build: (_input: ScenesInput) => notWritten(),
  output: () => ScenesAnswerSchema,
  check: ({ scenes, recommended }) =>
    recommended >= 0 && recommended < scenes.length
      ? null
      : "Polecana scena spoza listy.",
});
