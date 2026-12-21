import Link from "next/link";
import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { publicEnv } from "@/lib/public-env";
import IndicatorTile from "@/modules/customer-service/components/indicator/IndicatorTile";
import type { TileState } from "@/modules/customer-service/components/indicator/rules";
import ReplyTemplatesScreen, {
  type EditorTemplate,
  type ReplyTemplatesStart,
} from "@/modules/customer-service/components/settings/ReplyTemplatesScreen";
import {
  FIXTURES_NOW,
  indicatorScenes,
  templatesScenes,
} from "@/modules/customer-service/fixtures";
import type { ReplyVariant } from "@/modules/customer-service/schemas";
import { requirePageUser } from "@/server/auth/guards";

type IndicatorScene = {
  screen: "Wskaźnik";
  state: string;
  tile: TileState;
  open: boolean;
};
type TemplatesScene = {
  screen: "Szablony odpowiedzi";
  state: string;
  scene: keyof typeof templatesScenes;
};

const ready = (view: keyof typeof indicatorScenes): TileState => ({
  kind: "ready",
  view: indicatorScenes[view],
});

/** The states of mockup D "Wskaźnik" and "Szablony odpowiedzi", plus the two the mockup does not draw. */
const SCENES: (IndicatorScene | TemplatesScene)[] = [
  {
    screen: "Wskaźnik",
    state: "nic nie czeka",
    tile: ready("nothing"),
    open: false,
  },
  {
    screen: "Wskaźnik",
    state: "kilka spraw",
    tile: ready("several"),
    open: false,
  },
  {
    screen: "Wskaźnik",
    state: "pilna reklamacja",
    tile: ready("urgentClaim"),
    open: false,
  },
  {
    screen: "Wskaźnik",
    state: "rozwinięty podgląd",
    tile: ready("urgentClaim"),
    open: true,
  },
  {
    screen: "Wskaźnik",
    state: "przypomnienie na dziś",
    tile: ready("reminder"),
    open: true,
  },
  {
    screen: "Wskaźnik",
    state: "brak aktualnych danych z Allegro",
    tile: ready("stale"),
    open: true,
  },
  {
    screen: "Wskaźnik",
    state: "ładowanie",
    tile: { kind: "loading" },
    open: false,
  },
  {
    screen: "Wskaźnik",
    state: "nie udało się odczytać",
    tile: { kind: "unreadable" },
    open: true,
  },
  {
    screen: "Szablony odpowiedzi",
    state: "lista szablonów ze statystyką",
    scene: "list",
  },
  { screen: "Szablony odpowiedzi", state: "edycja wariantu", scene: "editing" },
  {
    screen: "Szablony odpowiedzi",
    state: "nieznane pole danych",
    scene: "unknownField",
  },
  { screen: "Szablony odpowiedzi", state: "zmiana zapisana", scene: "saved" },
];

/**
 * The contract view of a variant carries no `claim` yet, so the preview adds the choices of the claim window to the
 * variants of templates C and D to draw their line. Made up, like the rest of the fixtures.
 */
const CLAIMS: Record<string, ReplyVariant["claim"]> = {
  "C-zwrot-bez-odeslania": { resolution: "REFUND", stage: "NO_RETURN" },
  "C-odeslanie": { resolution: null, stage: "RETURN_REQUEST" },
  "C-wymiana": { resolution: "EXCHANGE", stage: "NO_RETURN" },
  "C-czesciowy": { resolution: "PARTIAL_REFUND", stage: "NO_RETURN" },
  D1: { resolution: "REFUND", stage: "RETURN_REQUEST" },
};

/**
 * The states of P1 (the indicator and "Szablony odpowiedzi") on fixed data, for building the screens. Does not exist in
 * production. "Zapisz zmiany" calls the real action, so use the state "zmiana zapisana" to see the result of a save.
 */
export default async function CustomerServiceSettingsFixturesPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  await requirePageUser();
  if (publicEnv.nodeEnv === "production") notFound();

  const { state } = await searchParams;
  const current = SCENES.find((scene) => scene.state === state) ?? SCENES[0];
  const now = Date.parse(FIXTURES_NOW);

  return (
    <>
      <SubpageHeading text="Stany obsługi klienta: wskaźnik i szablony" />
      <nav aria-label="Stany" className="mb-6 flex flex-col gap-1 text-sm">
        {["Wskaźnik", "Szablony odpowiedzi"].map((screen) => (
          <div key={screen} className="flex flex-wrap gap-x-3">
            <b>{screen}:</b>
            {SCENES.filter((scene) => scene.screen === screen).map((scene) => (
              <Link
                key={scene.state}
                href={{ query: { state: scene.state } }}
                aria-current={scene === current ? "page" : undefined}
                className="underline aria-[current=page]:font-bold"
              >
                {scene.state}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      {current?.screen === "Wskaźnik" && (
        <div className="ml-4 w-12">
          <IndicatorTile
            key={current.state}
            state={current.tile}
            now={now}
            defaultOpen={current.open}
          />
        </div>
      )}
      {current?.screen === "Szablony odpowiedzi" && (
        <TemplatesPreview scene={templatesScenes[current.scene]} now={now} />
      )}
    </>
  );
}

function TemplatesPreview({
  scene,
  now,
}: {
  scene: (typeof templatesScenes)[keyof typeof templatesScenes];
  now: number;
}) {
  const templates: EditorTemplate[] = scene.templates.map((template) => ({
    ...template,
    variants: template.variants.map((variant) => ({
      ...variant,
      claim: CLAIMS[variant.id] ?? null,
    })),
  }));
  const start: ReplyTemplatesStart = {
    editing: scene.editing && {
      ...scene.editing,
      // The mockup shows the refusal under the text of this state.
      showProblem: scene.editing.text.includes("{dostepny_od}"),
    },
    saved: scene.saved,
  };
  return (
    <ReplyTemplatesScreen
      key={JSON.stringify(start)}
      templates={templates}
      now={now}
      start={start}
    />
  );
}
