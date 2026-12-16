import type { DraftColor } from "@/modules/drafts/schemas";
import type { StageProps } from "../types";

/** The place of F5, after the last photo of a color, next to "Wgraj gotowe". Draws nothing until then. */
export default function PhotoAi(
  _props: StageProps<"photos"> & { color: DraftColor },
) {
  return null;
}
