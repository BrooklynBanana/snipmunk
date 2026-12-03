// A step's text is stored as parts (text with or without bold) and written in a rich-text editor of one line.

import type { Part, PmDoc } from "./model";

export const partsToDoc = (parts: Part[]): PmDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: parts.filter((p) => p.t).map((p) => ({ type: "text", text: p.t, ...(p.b ? { marks: [{ type: "bold" }] } : {}) })) }],
});

/** The first paragraph of a rich text as parts. */
export function docToParts(doc: PmDoc): Part[] {
  const out: Part[] = [];
  const walk = (n: unknown) => {
    const node = n as { type?: string; text?: string; marks?: { type: string }[]; content?: unknown[] };
    if (node.type === "text" && node.text) out.push({ t: node.text, ...(node.marks?.some((m) => m.type === "bold") ? { b: true } : {}) });
    else if (node.type === "hardBreak") out.push({ t: " " });
    node.content?.forEach(walk);
  };
  (doc.content?.[0] ? [doc.content[0]] : []).forEach(walk);
  return out;
}

/** A step's text as it comes back after it was stored. */
export const asStored = (doc: PmDoc): PmDoc => partsToDoc(docToParts(doc));

/** Pasted text for a field of one line: its line breaks become spaces. */
export const oneLine = (text: string): string => text.replace(/[ \t]*(?:\r\n|\r|\n)+[ \t]*/g, " ");
