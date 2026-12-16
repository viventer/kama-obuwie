import type { DraftColor } from "@/modules/drafts/schemas";
import type { StageProps } from "../types";

/** The place of F3: proposals under the title of one color. Draws nothing until then. */
export default function TitleAi(
  _props: StageProps<"titles"> & { color: DraftColor },
) {
  return null;
}
