/** "19.99" to 1999. The float 19.99 * 100 is 1998.99…, hence the rounding. */
export const toGrosze = (amount: string): number =>
  Math.round(Number(amount) * 100);

/** The shape of a price in our documents and in Allegro. */
export const pln = (grosze: number) => ({
  amount: (grosze / 100).toFixed(2),
  currency: "PLN" as const,
});

/** E.g. "9,99 zł". */
export const formatZloty = (amount: number): string =>
  `${amount.toFixed(2).replace(".", ",")} zł`;
