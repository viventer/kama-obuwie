import "server-only";

import { getAllegroEnv } from "@/server/env";

export type AllegroHeaders = {
  "Content-Type": string;
  Accept: string;
  "Accept-Language": string;
  Authorization: string;
  "User-Agent": string;
};

export const getSingleAllegroHeaders = (
  accessToken: string,
): AllegroHeaders => {
  return {
    "Content-Type": "application/vnd.allegro.public.v1+json",
    Accept: "application/vnd.allegro.public.v1+json",
    "Accept-Language": "pl-PL",
    Authorization: `Bearer ${accessToken}`,
    "User-Agent": getAllegroEnv().ALLEGRO_USER_AGENT,
  };
};
