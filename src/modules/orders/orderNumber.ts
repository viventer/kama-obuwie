const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // base32 without O, 0, 1, I

const CHANNEL_DIGIT = { AL1: "1", AL2: "2", POS: "3", DTC: "4" } as const;

/**
 * An order number: 3 characters of the time in seconds (base32), 3 random ones and the digit of the sales channel.
 */
export function generateOrderNumber(
  salesChannel: keyof typeof CHANNEL_DIGIT,
): string {
  const randomPart = Array.from(
    { length: 3 },
    () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)],
  ).join("");

  let timestampBase32 = "";
  let num = Math.floor(Date.now() / 1000);
  while (num > 0 && timestampBase32.length < 4) {
    timestampBase32 = ALPHABET[num % 32] + timestampBase32;
    num = Math.floor(num / 32);
  }

  return timestampBase32.slice(-3) + randomPart + CHANNEL_DIGIT[salesChannel];
}
