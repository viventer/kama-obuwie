import DescriptionAi from "./description/DescriptionAi";
import SectionAi from "./description/SectionAi";
import StagePending from "./StagePending";
import type { StageProps } from "./types";

export default function DescriptionStage(props: StageProps<"description">) {
  return (
    <>
      <DescriptionAi {...props} />
      <StagePending problems={props.problems} />
      {props.draft.description
        .filter(({ kind }) => kind === "text")
        .map((section) => (
          <SectionAi key={section.id} {...props} section={section} />
        ))}
    </>
  );
}
