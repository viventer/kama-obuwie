import StagePending from "./StagePending";
import TitleAi from "./titles/TitleAi";
import type { StageProps } from "./types";

export default function TitlesStage(props: StageProps<"titles">) {
  return (
    <>
      <StagePending problems={props.problems} />
      {props.draft.colors.map((color) => (
        <TitleAi key={color.id} {...props} color={color} />
      ))}
    </>
  );
}
