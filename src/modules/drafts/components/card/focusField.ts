import type { StageField } from "@/modules/drafts/stages";

const FOCUSABLE =
  'input, select, textarea, button, [contenteditable="true"], [tabindex]';

/** Takes the person from a problem to its field: the element with `data-field`, or the first field in it. */
export function focusField(field: StageField): void {
  const place = document.querySelector<HTMLElement>(
    `[data-field="${CSS.escape(field)}"]`,
  );
  if (!place) return;
  place.scrollIntoView({ block: "center" });
  const target = place.matches(FOCUSABLE)
    ? place
    : place.querySelector<HTMLElement>(FOCUSABLE);
  target?.focus({ preventScroll: true });
}
