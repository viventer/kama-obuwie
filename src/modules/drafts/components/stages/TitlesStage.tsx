import MerchantTitles from "./titles/MerchantTitles";
import OfferTitles from "./titles/OfferTitles";
import SimilarTitles from "./titles/SimilarTitles";
import type { StageProps } from "./types";

export default function TitlesStage(props: StageProps<"titles">) {
  return (
    <>
      <SimilarTitles {...props} />
      <OfferTitles {...props} />
      <MerchantTitles {...props} />
    </>
  );
}
