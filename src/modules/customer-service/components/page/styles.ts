// The colours of mockup D. Red and green come from the tokens moved towards the text colour, because the tokens alone have
// too little contrast on the card. The blue is the focus colour of the mockup, the amber the "waiting" colour.
export const BAD =
  "text-[color-mix(in_oklab,var(--destructive)_65%,var(--foreground))]";
export const GOOD =
  "text-[color-mix(in_oklab,var(--success)_75%,var(--foreground))]";
export const ACCENT =
  "text-[#7fb2d9] [@media(prefers-color-scheme:light)]:text-[#2e5e90]";
export const WARN =
  "text-[#e2a54a] [@media(prefers-color-scheme:light)]:text-[#8a5300]";

export const BG_INFO = "bg-[color-mix(in_oklab,var(--brand)_14%,transparent)]";
export const BG_BAD =
  "bg-[color-mix(in_oklab,var(--destructive)_14%,transparent)]";
export const BG_GOOD =
  "bg-[color-mix(in_oklab,var(--success)_14%,transparent)]";

/** The ring of the keyboard focus on links and plain buttons, as in the mockup. */
export const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7fb2d9] [@media(prefers-color-scheme:light)]:focus-visible:outline-[#2e5e90]";
