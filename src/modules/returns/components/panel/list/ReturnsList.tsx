import type { ReturnsList as ReturnsListData } from "@/modules/returns/schemas";
import ReturnsScreen from "./ReturnsScreen";

/**
 * The table of store and Allegro returns. A store row opens its card with `?return=<id>` in the address (the page
 * draws it over the list); an Allegro row keeps its own refund form and dialog. The filters and the page of the table
 * live in the screen, so they stay while the card opens and closes.
 */
export default function ReturnsList(list: ReturnsListData) {
  // The day labels need one "now" for the server and the browser, so it is read here.
  return <ReturnsScreen {...list} now={Date.now()} />;
}
