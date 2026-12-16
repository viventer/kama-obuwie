import StagePending from "./StagePending";
import type { StageProps } from "./types";

export default function PublishStage({ problems }: StageProps<"publish">) {
  return <StagePending problems={problems} />;
}
