import MerchantTitles from "./titles/MerchantTitles";
import OfferTitles from "./titles/OfferTitles";
import type { StageProps } from "./types";

export default function TitlesStage(props: StageProps<"titles">) {
  return (
    <>
      <OfferTitles {...props} />
      <MerchantTitles {...props} />
    </>
  );
}
