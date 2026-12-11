/** E.g. "9,99 zł". */
export const formatZloty = (amount: number): string =>
  `${amount.toFixed(2).replace(".", ",")} zł`;
