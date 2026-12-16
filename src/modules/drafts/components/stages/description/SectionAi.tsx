import type { DraftSection } from "@/modules/drafts/schemas";
import type { StageProps } from "../types";

/** The place of F4: the instruction and the proposal of one section. Draws nothing until then. */
export default function SectionAi(
  _props: StageProps<"description"> & { section: DraftSection },
) {
  return null;
}
