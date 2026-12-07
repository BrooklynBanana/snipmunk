import { describe, expect, it } from "vitest";
import { copiesCaptures, hidesAfterCopy, isCopyKey, type CopyContext, type CopyKey } from "./copyShortcut";

const key = (k: Partial<CopyKey>): CopyKey => ({ key: "c", code: "KeyC", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, ...k });
const free: CopyContext = { kind: "screenshot", inTextLayer: false, selectedText: "", overlayOpen: false };

describe("isCopyKey", () => {
  it("is Ctrl+C or Cmd+C, also with Caps Lock", () => {
    expect(isCopyKey(key({}))).toBe(true);
    expect(isCopyKey(key({ key: "C" }))).toBe(true);
    expect(isCopyKey(key({ ctrlKey: false, metaKey: true }))).toBe(true);
  });

  it("is not C alone or with Alt or Shift", () => {
    expect(isCopyKey(key({ ctrlKey: false }))).toBe(false);
    expect(isCopyKey(key({ altKey: true }))).toBe(false);
    expect(isCopyKey(key({ shiftKey: true }))).toBe(false);
  });

  it("goes by the key's place on layouts whose C key types another letter, but not where C is elsewhere", () => {
    expect(isCopyKey(key({ key: "ؤ" }))).toBe(true);
    expect(isCopyKey(key({ key: "j", code: "KeyC" }))).toBe(false);
    expect(isCopyKey(key({ key: "v", code: "KeyV" }))).toBe(false);
  });
});

describe("copiesCaptures", () => {
  it("copies captures in the screenshot list", () => {
    expect(copiesCaptures(free)).toBe(true);
  });

  it("leaves the key to the browser for the OCR text layer and selected text", () => {
    expect(copiesCaptures({ ...free, inTextLayer: true })).toBe(false);
    expect(copiesCaptures({ ...free, selectedText: "Invoice 42" })).toBe(false);
    expect(copiesCaptures({ ...free, selectedText: " \n" })).toBe(true);
  });

  it("does nothing while a dialog or menu is open, or in the other modes", () => {
    expect(copiesCaptures({ ...free, overlayOpen: true })).toBe(false);
    expect(copiesCaptures({ ...free, kind: "video" })).toBe(false);
    expect(copiesCaptures({ ...free, kind: "documents" })).toBe(false);
  });
});

describe("hidesAfterCopy", () => {
  it("puts the window away only when chosen, and only for screenshots", () => {
    expect(hidesAfterCopy({ hideAfterCopy: false, captureKind: "screenshot" })).toBe(false);
    expect(hidesAfterCopy({ hideAfterCopy: true, captureKind: "screenshot" })).toBe(true);
    expect(hidesAfterCopy({ hideAfterCopy: true, captureKind: "video" })).toBe(false);
    expect(hidesAfterCopy({ hideAfterCopy: true, captureKind: "documents" })).toBe(false);
  });
});
