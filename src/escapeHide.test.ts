import { describe, expect, it } from "vitest";
import { overlayOpen, plainEscape } from "./escapeHide";

const key = { key: "Escape", ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, repeat: false };

describe("plainEscape", () => {
  it("takes a plain press of Esc", () => {
    expect(plainEscape(key)).toBe(true);
  });

  it("leaves other keys, modifiers and a held key alone", () => {
    expect(plainEscape({ ...key, key: "Enter" })).toBe(false);
    expect(plainEscape({ ...key, ctrlKey: true })).toBe(false);
    expect(plainEscape({ ...key, altKey: true })).toBe(false);
    expect(plainEscape({ ...key, shiftKey: true })).toBe(false);
    expect(plainEscape({ ...key, metaKey: true })).toBe(false);
    expect(plainEscape({ ...key, repeat: true })).toBe(false);
  });
});

describe("overlayOpen", () => {
  // A stand-in for the document that matches the selectors it knows.
  const root = (present: string[]) =>
    ({
      querySelector: (selectors: string) => (selectors.split(",").some((s) => present.includes(s.trim())) ? {} : null),
    }) as unknown as ParentNode;

  it("sees dialogs, menus and popovers", () => {
    expect(overlayOpen(root(['[role="dialog"]']))).toBe(true);
    expect(overlayOpen(root(['[role="alertdialog"]']))).toBe(true);
    expect(overlayOpen(root(['[role="menu"]']))).toBe(true);
    expect(overlayOpen(root([".dw-popover"]))).toBe(true);
  });

  it("is false when nothing floats above the window", () => {
    expect(overlayOpen(root([]))).toBe(false);
    // The list of captures is a listbox too, and always there.
    expect(overlayOpen(root(['[role="listbox"]']))).toBe(false);
  });
});
