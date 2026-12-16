import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import { DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME } from "@/modules/offers/constants";

export type ResponsibleProducer = { id: string; name: string };

const PATH = "/sale/responsible-producers";
const ERROR_MESSAGE = "Błąd podczas pobierania producentów odpowiedzialnych";

/** Throws when Allegro does not answer: an offer built without the list would silently get the default producer. */
export async function getResponsibleProducers(
  signal?: AbortSignal,
): Promise<ResponsibleProducer[]> {
  const { responsibleProducers } = await allegroRequest<{
    responsibleProducers?: ResponsibleProducer[];
  }>({ path: PATH, errorMessage: ERROR_MESSAGE, signal });
  return responsibleProducers ?? [];
}

/** Allegro refuses a producer that is not on the account, so an unknown name becomes the default one. */
export function resolveResponsibleProducerName(
  name: string,
  producers: ResponsibleProducer[],
): string {
  const trimmed = name.trim();
  if (producers.some((producer) => producer.name === trimmed)) return trimmed;
  console.warn(
    `Responsible producer "${trimmed}" is not on the Allegro account, using ${DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME}.`,
  );
  return DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME;
}

export async function getResponsibleProducerName(id: string): Promise<string> {
  try {
    const producer = await allegroRequest<ResponsibleProducer>({
      path: `${PATH}/${id}`,
      errorMessage: ERROR_MESSAGE,
    });
    return producer.name;
  } catch (error) {
    // Some accounts cannot read a single producer.
    const producer = (await getResponsibleProducers()).find((p) => p.id === id);
    if (!producer) throw error;
    return producer.name;
  }
}
