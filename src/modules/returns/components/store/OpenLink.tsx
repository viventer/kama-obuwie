"use client";

/**
 * F8 K1. Reads the token from `location.hash` and shows a button. Only a click posts it to `/api/returns/link/open`, never
 * the load of the page: mail scanners open links and would use it up. Then replaces the address with
 * `/info/returns/form/orders`. 400 is "link wygasł lub użyty" with "Wyślij nowy link".
 */
export default function OpenLink() {
  return <h1 className="text-2xl font-medium">Zgłoś zwrot</h1>;
}
