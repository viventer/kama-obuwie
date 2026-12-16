import ParametersAi from "./parameters/ParametersAi";
import StagePending from "./StagePending";
import type { StageProps } from "./types";

export default function ParametersStage(props: StageProps<"parameters">) {
  return (
    <>
      <ParametersAi {...props} />
      <StagePending problems={props.problems} />
    </>
  );
}
