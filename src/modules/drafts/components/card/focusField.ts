import type { StageField } from "@/modules/drafts/stages";

const FOCUSABLE =
  'input, select, textarea, button, [contenteditable="true"], [tabindex]';

const placeOf = (field: StageField): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-field="${CSS.escape(field)}"]`);

/**
 * Takes the person from a problem to its field: the element with `data-field`, or the first field in it. "Akceptuj" of
 * a section shows only once its proposal is read, so until then it is the section.
 */
export function focusField(field: StageField): void {
  const place =
    placeOf(field) ??
    (field.startsWith("accept:")
      ? placeOf(`section:${field.slice("accept:".length)}`)
      : null);
  if (!place) return;
  place.scrollIntoView({ block: "center" });
  const target = place.matches(FOCUSABLE)
    ? place
    : place.querySelector<HTMLElement>(FOCUSABLE);
  target?.focus({ preventScroll: true });
}

/** After a change that took the clicked button away or disabled it: the focus goes to the element that stands for it. */
export function keepFocus(selector: string): void {
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (!active || active === document.body || active.matches(":disabled"))
      document.querySelector<HTMLElement>(selector)?.focus();
  });
}
