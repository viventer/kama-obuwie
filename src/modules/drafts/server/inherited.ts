import "server-only";

import type { ProductWithId } from "@/modules/catalog/schemas";
import { sectionsOf } from "../description";
import type { ProductDraft } from "../schemas";

/** What a draft with new colors takes from the published model (K27). The sizing table goes to `basics`. */
export const inheritedFrom = (product: ProductWithId) => ({
  categoryId: product.categoryId,
  parameters: product.parameters ?? { required: {}, optional: {} },
  responsibleProducer: product.responsibleProducer?.AL1,
  features: product.features ?? [],
  otherInfo: product.otherInfo,
  description: sectionsOf(product.description ?? [], () => crypto.randomUUID()),
});

/** The draft with the table, the parameters and the description that the model has now. */
export const withInherited = <T extends ProductDraft>(
  draft: T,
  product: ProductWithId,
): T => ({
  ...draft,
  ...inheritedFrom(product),
  basics: { ...draft.basics, sizingTableId: product.sizingTableId },
});
