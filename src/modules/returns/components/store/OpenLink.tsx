"use client";

/**
 * F8 K1. Reads the token from `location.hash`, posts it once to `/api/returns/link/open` and replaces the address with
 * `/info/returns/form/orders`. 400 is "link wygasł lub użyty" with "Wyślij nowy link".
 */
export default function OpenLink() {
  return <h1 className="text-2xl font-medium">Zgłoś zwrot</h1>;
}
