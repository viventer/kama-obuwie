"use client";

import { countActions } from "@/modules/background-actions/components/indicator/logic";
import { useBackgroundActions } from "@/modules/background-actions/hooks/useBackgroundActions";
import IndicatorTile from "./IndicatorTile";
import type { TileState } from "./rules";

/** Height of the tile of background actions: one row, or two when failed and running actions are both shown. */
const TILE_ROW_PX = 44;
const TILE_TWO_ROWS_PX = 64;
const TILE_GAP_PX = 8;
/** `top-16` of the tile of background actions. */
const TOP_PX = 64;

/**
 * The second tile of the corner of the panel, under the tile of background actions (spec §3.2). It reads the state from
 * the one poll of background actions (`useBackgroundActions().customerService`) and has no poll of its own. After an
 * action on the page, `refresh({ now: true })` of the same hook reads it again.
 */
export default function CustomerServiceIndicator() {
  const { data, error, customerService } = useBackgroundActions();
  const state: TileState =
    error || customerService === null
      ? { kind: "unreadable" }
      : customerService === undefined
        ? { kind: "loading" }
        : { kind: "ready", view: customerService };

  // The other tile is fixed too and cannot be changed, so this one is placed under it by its height.
  const { failed, running } = countActions(data?.actions ?? []);
  const above = !error && failed && running ? TILE_TWO_ROWS_PX : TILE_ROW_PX;

  return (
    <div
      style={{ top: TOP_PX + above + TILE_GAP_PX }}
      className="fixed left-2 z-50 w-12 transition-[left] duration-200 ease-linear peer-data-[state=expanded]:left-[calc(var(--sidebar-width)+0.5rem)]"
    >
      <IndicatorTile state={state} now={Date.now()} />
    </div>
  );
}
