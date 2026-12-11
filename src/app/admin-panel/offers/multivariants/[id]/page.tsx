import Image from "next/image";
import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import ConnectOffer from "@/modules/offers/components/ConnectOffer";
import DisconnectOffer from "@/modules/offers/components/DisconnectOffer";
import { isValidUrl } from "@/modules/offers/components/helpers/validation";
import OfferProductInfo from "@/modules/offers/components/OfferProductInfo";
import type { OfferWithId } from "@/modules/offers/schemas";
import { getLegacyOffers, getOffer } from "@/modules/offers/server/queries";
import { requirePageUser } from "@/server/auth/guards";
import { getImageUrl } from "@/server/storage-urls";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return {
    title: "Edytuj warianty",
  };
}

export default async function Multivariants(props: Props) {
  const actor = await requirePageUser();

  const { id } = await props.params;
  const offerData = await getOffer(actor, id);
  if (!offerData) notFound();

  const connectedOffersIds = offerData.connectedOffers || [];
  const connectedOffersData: OfferWithId[] = [];
  for (const offerId of connectedOffersIds) {
    const connectedOfferData = await getOffer(actor, offerId);
    if (connectedOfferData) {
      connectedOffersData.push(connectedOfferData);
    }
  }

  const thumbnailUrl = isValidUrl(offerData.thumbnail)
    ? offerData.thumbnail
    : await getImageUrl(offerData.thumbnail!);

  const connectedOffersThumbnails: Record<string, string | null> = {};
  for (const co of connectedOffersData) {
    if (isValidUrl(co.thumbnail)) {
      connectedOffersThumbnails[co.id] = co.thumbnail as string;
    } else if (co.thumbnail) {
      connectedOffersThumbnails[co.id] = await getImageUrl(co.thumbnail);
    } else {
      connectedOffersThumbnails[co.id] = null;
    }
  }

  const availableOffersToConnect = await getLegacyOffers(actor);

  return (
    <div>
      <SubpageHeading text="Edytuj warianty" />
      <div className="flex flex-col gap-4">
        <OfferProductInfo
          thumbnail={thumbnailUrl!}
          SKU={offerData.SKU || ""}
          signature={offerData.signature || ""}
        />
        <ConnectOffer
          offerId={offerData.id}
          availableOffers={availableOffersToConnect.filter(
            (o) => o.id !== offerData.id && !connectedOffersIds.includes(o.id),
          )}
        />
        <section>
          <h3 className="text-lg font-medium mb-2">Powiązane oferty</h3>
          {connectedOffersData.length > 0 ? (
            connectedOffersData.map((offer) => (
              <div
                key={offer.id}
                className="p-4 border rounded mb-4 flex items-center gap-4 justify-between"
              >
                <div className="flex gap-4 items-center">
                  {connectedOffersThumbnails[offer.id] ? (
                    <Image
                      src={connectedOffersThumbnails[offer.id]!}
                      alt={offer.signature}
                      width={100}
                      height={100}
                    />
                  ) : (
                    <div className="w-24 h-24 bg-muted-foreground/10 rounded" />
                  )}
                  <div>
                    <p className="font-medium">{offer.signature}</p>
                    <p className="text-sm text-muted-foreground">{offer.SKU}</p>
                  </div>
                </div>
                <DisconnectOffer
                  offerId={offerData.id}
                  offerToDisconnectId={offer.id}
                />
              </div>
            ))
          ) : (
            <p>Brak powiązanych ofert.</p>
          )}
        </section>
      </div>
    </div>
  );
}
