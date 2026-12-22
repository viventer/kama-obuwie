import type { PageLinks } from "./ui";

const CONNECT_ALLEGRO = "/admin-auth/allegro-connect";

/** The addresses out of the page. The sandbox of Allegro has its own host for every one of them. */
export function pageLinks(allegroBaseUrl: string): PageLinks {
  const isSandbox = allegroBaseUrl.includes("allegrosandbox");
  return {
    allegroBase: allegroBaseUrl.replace(/\/$/, ""),
    salesCenter: `https://salescenter.allegro.com${isSandbox ? ".allegrosandbox.pl" : ""}`,
    connectAllegro: CONNECT_ALLEGRO,
  };
}
