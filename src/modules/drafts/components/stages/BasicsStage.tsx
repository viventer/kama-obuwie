import StagePending from "./StagePending";
import type { StageProps } from "./types";

export default function BasicsStage({ problems }: StageProps<"basics">) {
  return <StagePending problems={problems} />;
}
