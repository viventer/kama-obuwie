/** Polish account number: 26 digits. Spaces, dashes and a leading "PL" are dropped. */
export const normalizeBankAccount = (value: string): string =>
  value.replace(/[\s-]/g, "").replace(/^PL/i, "");

/** Checks the length and the IBAN checksum (mod 97) of a normalized number. */
export function isValidBankAccount(digits: string): boolean {
  if (!/^\d{26}$/.test(digits)) return false;
  // IBAN rule: the country and the checksum go to the end, with "PL" written as 2521.
  const rearranged = `${digits.slice(2)}2521${digits.slice(0, 2)}`;
  return BigInt(rearranged) % BigInt(97) === BigInt(1);
}
