import Image from "next/image";
import { choosingSizeImageFilePath } from "@/lib/constants";
import { getImageUrl } from "@/lib/image-url";
import type { StageContext } from "@/modules/drafts/stages";

/**
 * The fixed section of every description: the picture and the text the offers get, with the whole table. The text is
 * the one of `getFormattedSizingTable`.
 */
export default function SizeGuide({
  sizingTable,
}: {
  sizingTable: StageContext["sizingTable"];
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-1">
        <span className="relative block aspect-[8/7] overflow-hidden rounded-xs bg-muted">
          <Image
            src={getImageUrl(choosingSizeImageFilePath)}
            alt="Jak zmierzyć stopę"
            fill
            unoptimized
            className="object-contain"
          />
        </span>
        <p className="text-sm text-muted-foreground">Stałe zdjęcie</p>
      </div>
      <div className="flex max-h-80 flex-col gap-2 overflow-y-auto text-sm">
        <b className="text-base">Jak dobrać rozmiar?</b>
        <p>
          <b>1.</b> Stojąc na kartce papieru odrysuj kontur stopy.
        </p>
        <p>
          <b>2.</b> Zmierz w centymetrach odległość pomiędzy najdalszymi
          punktami (A).
        </p>
        <p>
          <b>3.</b> Dodaj do wyniku 0,5 cm i porównaj z długościami podanymi
          poniżej:
        </p>
        {sizingTable ? (
          <ul>
            {sizingTable.insoleLengths.map(({ size, insoleLength }) => (
              <li key={size}>
                <b>r. {size}</b> - {insoleLength} cm
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">
            Długości pojawią się po wybraniu tabeli rozmiarów w Danych
            podstawowych.
          </p>
        )}
      </div>
    </div>
  );
}
