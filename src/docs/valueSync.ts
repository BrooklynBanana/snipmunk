// Keeps a rich-text editor and the value its owner holds in step without ever moving the caret on its own.
//
// While something is written, the editor is the one that is right. What is written goes to the owner a moment later and
// the owner hands it back: that echo is recognised and left alone, also when the owner stores it in another shape and
// when more was typed in the meantime. Only a value that really differs (the document's undo, "reset text") is taken in,
// and then as the smallest change, so the caret and the selection stay with their text. Nothing at all happens in the
// middle of an input method's composition (Telex, Pinyin, Kana ...): it is dealt with when the composition ends.

import type { Node as PmNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { PmDoc } from "./model";

/** What of the editor's view this needs. */
export interface SyncView {
  readonly state: EditorState;
  readonly composing: boolean;
  dispatch(tr: Transaction): void;
}

export interface SyncOptions {
  view: () => SyncView | null;
  /** Hands what is written to the owner. */
  commit: (doc: PmDoc) => void;
  /** What the owner gives back for a committed document, if it does not keep it as it is. */
  normalize?: (doc: PmDoc) => PmDoc;
  /** How long after the last change it is committed. */
  delay?: number;
}

/** The change from the shown document to `next` that touches nothing outside of what differs. */
function smallestChange(state: EditorState, next: PmNode): Transaction {
  const cur = state.doc;
  const start = cur.content.findDiffStart(next.content);
  const end = cur.content.findDiffEnd(next.content);
  if (start !== null && end) {
    let { a, b } = end;
    // (a repeated letter lets the two ends overlap)
    const overlap = start - Math.min(a, b);
    if (overlap > 0) {
      a += overlap;
      b += overlap;
    }
    const tr = state.tr.replace(start, a, next.slice(start, b));
    if (tr.doc.eq(next)) return tr;
  }
  return state.tr.replaceWith(0, cur.content.size, next.content);
}

export function createValueSync(options: SyncOptions) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // What the owner will hand back for the last commit, and a value that came during a composition.
  let echo: PmDoc | null = null;
  let waiting: PmDoc | null = null;

  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  /** Commit what is written now (the editor lost the focus). */
  const flush = () => {
    cancel();
    const view = options.view();
    if (!view) return;
    const doc = view.state.doc.toJSON() as PmDoc;
    echo = options.normalize ? options.normalize(doc) : doc;
    options.commit(doc);
  };

  /** Something was written: commit it in a moment (never in the middle of a composition). */
  const edited = () => {
    cancel();
    timer = setTimeout(() => (options.view()?.composing ? edited() : flush()), options.delay ?? 400);
  };

  /** The owner's value changed. Says whether the shown text was changed. */
  const receive = (value: PmDoc | null): boolean => {
    const view = options.view();
    if (!view || !value) return false;
    if (view.composing) {
      waiting = value;
      return false;
    }
    const expected = echo;
    echo = null;
    // (compared as documents: the order of keys and attributes left out say nothing)
    const parse = (doc: PmDoc) => view.state.schema.nodeFromJSON(doc);
    const next = parse(value);
    if (next.eq(view.state.doc) || (expected && next.eq(parse(expected)))) return false;
    // What is shown now takes the place of typing that was not committed yet.
    cancel();
    view.dispatch(smallestChange(view.state, next).setMeta("preventUpdate", true).setMeta("addToHistory", false));
    return true;
  };

  /** Call after the composition ended and the editor has taken in its text. */
  const compositionEnded = () => {
    const value = waiting;
    waiting = null;
    if (!(value && receive(value))) edited();
  };

  return { edited, flush, receive, compositionEnded, dispose: cancel };
}

export type ValueSync = ReturnType<typeof createValueSync>;
