import { z } from "zod";

/** Made by the browser (`crypto.randomUUID()`), or `system:<task>` for automatic tasks. */
export const ActionIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9:_-]{1,100}$/, "Nieprawidłowy identyfikator akcji");

/** An order number, an offer key and so on. "@" is reserved by the store. */
export const ItemKeySchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[^@]/, "Nieprawidłowy element");

export const ActionInputSchema = z.object({ actionId: ActionIdSchema });

export const ItemInputSchema = z.object({
  actionId: ActionIdSchema,
  key: ItemKeySchema,
});

/** "Ponów" for one item, "Ponów poprawione (N)" for a shared reason, "Nie wykonało się, ponów". */
export const RetryItemsSchema = z.object({
  actionId: ActionIdSchema,
  keys: z.array(ItemKeySchema).min(1).max(1000),
});

/** "Wykonało się", with the number from the service when the operation asks for it. Spaces are removed on the server. */
export const ConfirmItemSchema = ItemInputSchema.extend({
  number: z.string().trim().min(1).max(100).optional(),
});

export const SearchItemsSchema = z.object({
  query: z.string().trim().min(2).max(100),
});

/** `GET /api/background-actions`: `items=1` adds the items of failed and running actions, `id` all items of one. */
export const ActionsQuerySchema = z.object({
  items: z.literal("1").optional(),
  id: ActionIdSchema.optional(),
});

export type RetryItemsInput = z.output<typeof RetryItemsSchema>;
export type ConfirmItemInput = z.output<typeof ConfirmItemSchema>;
export type ItemInput = z.output<typeof ItemInputSchema>;
export type ActionInput = z.output<typeof ActionInputSchema>;
export type ActionsQuery = z.output<typeof ActionsQuerySchema>;
