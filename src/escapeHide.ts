// Esc puts the main window away (to the tray), but only as the very last thing Esc does: a dialog, a menu or a popover, a tool,
// the marks and the selection all take it first.

/** Something floats above the window that Esc closes first: a dialog, a menu or a popover. */
export function overlayOpen(root: ParentNode = document): boolean {
  return root.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], .dw-popover') !== null;
}

/** A plain press of Esc: no modifier and not held down (a held key must not put the window away by itself). */
export function plainEscape(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey" | "repeat">): boolean {
  return e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && !e.repeat;
}
