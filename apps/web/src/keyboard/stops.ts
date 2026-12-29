// Purpose: the places the keyboard moves the focus between, read from the
// drawn page.
// Logic: finds the open window or menu on top, the rows (data-row, with their
// main control data-row-main) and the other controls, and which keys a field
// keeps for itself.
// Exports: `topPopup`, `popupCloses`, `currentToasts`, `currentRow`,
// `findControl`, `shortcutControls`, `stopsIn`, `typesInto`, `listOpen` and
// `keepsKey`, for the keyboard's listener and the labels of F.

// A toast can take the focus itself, but there is nothing to do on it.
const controls =
  'a[href], button, input, select, textarea, [role="radio"], [tabindex="0"]:not([role$="dialog"])';

const shown = (element: HTMLElement) =>
  element.checkVisibility({ visibilityProperty: true });

const all = (scope: ParentNode, selector: string) => [
  ...scope.querySelectorAll<HTMLElement>(selector),
];

// Base UI marks an open popup with data-open; one that is closing has lost it.
// Toasts are dialogs too, but never have it.
const popups = ":is([role=dialog], [role=alertdialog], [role=menu])";

export const topPopup = () =>
  all(document, `${popups}[data-open]`).at(-1) ?? null;

// A window or menu that is fading out.
export const popupCloses = () =>
  all(document, `${popups}[data-closed]`).some(shown);

// The toasts, when the focus is on one: F6 brings it there.
export const currentToasts = (element: Element) =>
  element.closest<HTMLElement>("[data-toasts]");

export const currentRow = (element: Element | null) =>
  // Stryker disable next-line OptionalChaining: a page being looked at has it
  element?.closest<HTMLElement>("[data-row]") ?? null;

// The control of a shortcut: the visible one or, on the page, the entry of the
// screen's own closed menu.
export function findControl(id: string, popup: HTMLElement | null) {
  const found = all(popup ?? document, `[data-shortcut~="${id}"]`);
  return (
    found.find(shown) ??
    (popup ? undefined : found.find((one) => one.closest("[data-screen-menu]")))
  );
}

// The visible controls that have a shortcut, which does something now. An open
// menu's entries show their letters themselves.
export const shortcutControls = (popup: HTMLElement | null) =>
  popup?.role === "menu"
    ? []
    : all(popup ?? document, "[data-shortcut]").filter(
        (one) =>
          shown(one) && !one.matches(':disabled, [aria-disabled="true"]'),
      );

const usable = (element: HTMLElement) =>
  shown(element) &&
  !element.matches(':disabled, [aria-disabled="true"], [aria-hidden="true"]') &&
  // A radio button is a stop of its own, though Tab takes the group as one, and
  // so is a row with nothing to press.
  (element.tabIndex >= 0 || element.matches('[role="radio"], [data-row-main]'));

// The rows' main controls, then what else there is to use without a shortcut (or
// with data-stop, for one that stands among others, as a setting does); with `every`, all
// the controls as they stand.
export function stopsIn(popup: HTMLElement | null, every: boolean) {
  const scope = popup ?? document;
  const rows = all(scope, "[data-row-main]").filter(usable);
  const rest = all(scope, controls).filter(usable);
  return {
    rows,
    stops: every
      ? rest
      : [
          ...rows,
          ...rest.filter(
            (one) =>
              !one.matches("[data-shortcut]:not([data-stop])") &&
              !currentRow(one),
          ),
        ],
  };
}

// A field where a letter is text, or chooses an option.
export const typesInto = (element: Element) =>
  element.matches("input:not([type=checkbox], [type=radio]), textarea, select");

// Whether a field shows a list now: its own choices, or suggestions.
export function listOpen(element: Element) {
  // A browser that does not know :open keeps an open list's keys to itself;
  // :is() makes it an answer of no instead of an error.
  return element instanceof HTMLSelectElement
    ? element.matches(":is(:open)")
    : typesInto(element) && element.ariaExpanded === "true";
}

// Whether a field (`typesInto`) uses the key itself.
export function keepsKey(element: HTMLElement, key: string) {
  // Passing a list of choices must not choose; Space opens it.
  if (element instanceof HTMLSelectElement) return listOpen(element);
  if (/Home|End/.test(key)) return true;
  const field = element as HTMLInputElement | HTMLTextAreaElement;
  const back = /Left|Up/.test(key);
  const atEdge =
    field.selectionStart === field.selectionEnd &&
    field.selectionStart === (back ? 0 : field.value.length);
  // A longer text's ↑ and ↓ move by lines, and leave it at its ends.
  if (/Up|Down/.test(key))
    return element instanceof HTMLTextAreaElement ? !atEdge : listOpen(element);
  // A number has ↑ and ↓ for its steps, so ← and → leave it at its ends.
  return !(field.inputMode === "decimal" && atEdge);
}
