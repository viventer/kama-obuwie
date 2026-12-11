import { Client } from "@upstash/qstash";
import { getQstashEnv } from "@/server/env";

let qstashClient: Client | undefined;

// Created on first use, so a build does not need the QStash secrets.
export function getQstashClient(): Client {
  qstashClient ??= new Client({ token: getQstashEnv().QSTASH_TOKEN });
  return qstashClient;
}
