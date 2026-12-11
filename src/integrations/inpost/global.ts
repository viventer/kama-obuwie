import { getInpostEnv } from "@/server/env";

export function getInpostHeaders() {
  return {
    Authorization: `Bearer ${getInpostEnv().INPOST_API_SHIPX}`,
  };
}
