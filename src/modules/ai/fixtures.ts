import type {
  AiLimits,
  AiPerson,
  AiProposalView,
  AiVersionView,
} from "@/server/ai/types";
import type { DemoOutput } from "./schemas";

/**
 * Every state of the AI bar (spec §4) in the shape the panel reads. Only the server component of the test page,
 * `src/app/admin-panel/dev/ai/page.tsx`, imports this file and passes the states in props, so they never get into the
 * browser bundle.
 */

const ANNA: AiPerson = { id: "u-anna", name: "Anna" };
const PIOTR: AiPerson = { id: "u-piotr", name: "Piotr" };

const limits: AiLimits = {
  user: "OK",
  company: "OK",
  remainingUsd: null,
  images: "OK",
  imagesRemainingUsd: null,
  resetsAt: {
    user: "2026-12-15T23:00:00.000Z",
    company: "2026-12-31T23:00:00.000Z",
  },
};

const version = (
  n: number,
  text: string,
  by: AiPerson,
  instruction: string | null = null,
): AiVersionView => ({
  n,
  output: { text } satisfies DemoOutput,
  imageUrl: null,
  instruction,
  by,
  createdAt: `2026-12-15T12:0${n}:00.000Z`,
});

const versions = [
  version(1, "Sandały damskie na słupku, złote, z zapięciem na kostce", ANNA),
  version(2, "Złote sandały na słupku", ANNA, "krócej, bez słowa damskie"),
  version(3, "Złote sandały na stabilnym słupku, idealne na wesele", PIOTR),
];

const empty: AiProposalView = {
  subjectKey: "demo_fixture",
  state: "NONE",
  versions: [],
  current: null,
  accepted: null,
  instruction: null,
};

const proposal: AiProposalView = {
  ...empty,
  state: "PROPOSAL",
  versions,
  current: 3,
};

export const proposalFixtures: Array<{
  name: string;
  proposal: AiProposalView;
  limits: AiLimits;
}> = [
  { name: "Brak", proposal: empty, limits },
  {
    name: "Generowanie, pierwsza wersja",
    proposal: { ...empty, state: "GENERATING" },
    limits,
  },
  {
    name: "Generowanie ponownie",
    proposal: { ...proposal, state: "GENERATING" },
    limits,
  },
  {
    name: "Poprawka",
    proposal: {
      ...proposal,
      state: "FIXING",
      instruction: "krócej, bez słowa damskie",
    },
    limits,
  },
  { name: "Propozycja, 3 wersje", proposal, limits },
  {
    name: "Zaakceptowane",
    proposal: {
      ...proposal,
      state: "ACCEPTED",
      current: 2,
      accepted: {
        n: 2,
        by: ANNA,
        at: "2026-12-15T13:02:00.000Z",
        edited: false,
      },
    },
    limits,
  },
  {
    name: "Błąd bez wersji",
    proposal: { ...empty, state: "ERROR" },
    limits,
  },
  {
    name: "Błąd, są wcześniejsze wersje",
    proposal: { ...proposal, state: "ERROR" },
    limits,
  },
  {
    name: "Limit osoby",
    proposal,
    limits: { ...limits, user: "LIMIT" },
  },
  {
    name: "Limit firmy",
    proposal: empty,
    limits: { ...limits, company: "LIMIT", remainingUsd: 0 },
  },
  {
    name: "Budżet 80%",
    proposal: empty,
    limits: { ...limits, remainingUsd: 9.8 },
  },
];
