// Typing in a guide's texts never moves the caret (issue #4). The editor's real schema and states are used, with a view
// that only holds the state (and says whether an input method is composing); no page is needed.
import { getSchema } from "@tiptap/core";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Part, PmDoc } from "./model";
import { asStored, docToParts, oneLine, partsToDoc } from "./stepText";
import { createValueSync, type SyncView } from "./valueSync";

const step = getSchema([StarterKit.configure({ heading: false, bulletList: false, orderedList: false, listItem: false, blockquote: false, codeBlock: false, code: false, horizontalRule: false, italic: false, strike: false, underline: false, link: false })]);
const cover = getSchema([StarterKit.configure({ heading: false }), TextStyleKit, TextAlign.configure({ types: ["paragraph"], alignments: ["start", "center", "end"], defaultAlignment: null })]);

/** A step text as the recorder writes it: with a bold name in it. */
const PARTS: Part[] = [{ t: "Click " }, { t: "Save", b: true }, { t: " in the window" }];

/** An editor and its owner, as the guide's step is: the owner stores parts and hands a new value back after each commit. */
function setup(options: { parts?: Part[]; schema?: typeof step } = {}) {
  const schema = options.schema ?? step;
  let state = EditorState.create({ doc: schema.nodeFromJSON(partsToDoc(options.parts ?? PARTS)) });
  const dispatched: Transaction[] = [];
  const view = {
    get state() {
      return state;
    },
    composing: false,
    dispatch(tr: Transaction) {
      dispatched.push(tr);
      state = state.apply(tr);
    },
  };
  const commits: Part[][] = [];
  const values: PmDoc[] = [];
  const sync = createValueSync({
    view: () => view as SyncView,
    commit: (doc) => {
      commits.push(docToParts(doc));
      values.push(partsToDoc(docToParts(doc)));
    },
    normalize: asStored,
  });
  /** The owner's new values arrive (React renders after the commit). */
  const echo = () => values.splice(0).forEach((v) => sync.receive(v));
  const edit = (tr: Transaction) => {
    state = state.apply(tr);
    sync.edited();
  };
  return {
    view,
    sync,
    commits,
    dispatched,
    echo,
    caret: () => state.selection.from,
    text: () => state.doc.textContent,
    parts: () => docToParts(state.doc.toJSON() as PmDoc),
    /** Put the caret after the first `after` in the text. */
    at: (after: string) => {
      const pos = 1 + state.doc.textContent.indexOf(after) + after.length;
      state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)));
      return pos;
    },
    type: (s: string) => edit(state.tr.insertText(s)),
    backspace: () => edit(state.tr.delete(state.selection.from - 1, state.selection.from)),
    edit,
    state: () => state,
    /** A pause long enough for the commit, then the owner's answer. */
    pause: () => {
      vi.advanceTimersByTime(500);
      echo();
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("typing in the middle of a step text", () => {
  // The cause of #4: the stored value is the same text in another shape, so comparing the two as JSON said "changed".
  it("gets back its own text with the keys in another order", () => {
    const t = setup();
    const own = t.state().doc.toJSON() as PmDoc;
    expect(JSON.stringify(asStored(own))).not.toBe(JSON.stringify(own));
    expect(step.nodeFromJSON(asStored(own)).eq(t.state().doc)).toBe(true);
  });

  it("keeps the caret where it is when the stored text comes back", () => {
    const t = setup();
    const start = t.at("Cli");
    t.type("X");
    t.type("Y");
    t.pause();
    expect(t.text()).toBe("CliXYck Save in the window");
    expect(t.caret()).toBe(start + 2);
    expect(t.dispatched).toHaveLength(0);
    t.type("Z");
    expect(t.text()).toBe("CliXYZck Save in the window");
    expect(t.commits).toHaveLength(1);
  });

  it("keeps what was typed after the commit, before its echo arrived", () => {
    const t = setup();
    const start = t.at("Cli");
    t.type("a");
    vi.advanceTimersByTime(500);
    t.type("b");
    t.echo();
    expect(t.text()).toBe("Cliabck Save in the window");
    expect(t.caret()).toBe(start + 2);
    t.pause();
    expect(t.commits.at(-1)?.[0].t).toBe("Cliabck ");
  });

  it("keeps the caret after deleting, pasting and inside the bold part", () => {
    const t = setup();
    const start = t.at("Sa");
    t.backspace();
    t.pause();
    expect(t.caret()).toBe(start - 1);
    t.type("pasted words");
    t.pause();
    expect(t.caret()).toBe(start - 1 + "pasted words".length);
    expect(t.parts()).toEqual([{ t: "Click " }, { t: "Spasted wordsve", b: true }, { t: " in the window" }]);
    expect(t.dispatched).toHaveLength(0);
  });

  it("keeps the selection when bold is switched on and off", () => {
    const t = setup();
    const { state } = t.view;
    t.edit(state.tr.setSelection(TextSelection.create(state.doc, 14, 20)));
    t.edit(t.view.state.tr.addMark(14, 20, step.marks.bold.create()));
    t.pause();
    expect([t.state().selection.from, t.state().selection.to]).toEqual([14, 20]);
    t.edit(t.view.state.tr.removeMark(14, 20, step.marks.bold));
    t.pause();
    expect([t.state().selection.from, t.state().selection.to]).toEqual([14, 20]);
    expect(t.dispatched).toHaveLength(0);
  });

  it("follows an input method that rewrites with Backspace and a new character (Unikey, Telex, VNI)", () => {
    const t = setup();
    const start = t.at("Click ");
    // "tie" + e -> "tiê", + s -> "tiế": each time the old letter goes and the new one comes, also with a commit in between.
    for (const c of "tie") t.type(c);
    t.backspace();
    t.type("ê");
    t.backspace();
    vi.advanceTimersByTime(500);
    t.type("ế");
    t.echo();
    t.type("n");
    t.type("g");
    t.pause();
    expect(t.text()).toBe("Click tiếngSave in the window");
    expect(t.caret()).toBe(start + "tiếng".length);
    expect(t.dispatched).toHaveLength(0);
  });
});

describe("an input method's composition", () => {
  it("is neither committed nor written over until it ends", () => {
    const t = setup();
    const start = t.at("Cli");
    t.view.composing = true;
    t.type("n");
    vi.advanceTimersByTime(2000);
    t.type("i");
    // The owner's value changes meanwhile: nothing is touched.
    expect(t.sync.receive(partsToDoc(PARTS))).toBe(false);
    expect(t.commits).toHaveLength(0);
    expect(t.dispatched).toHaveLength(0);
    expect(t.caret()).toBe(start + 2);
  });

  it("is committed once when it ends, with the caret behind it", () => {
    const t = setup();
    const start = t.at("Cli");
    t.view.composing = true;
    t.type("ni");
    vi.advanceTimersByTime(2000);
    t.view.composing = false;
    t.edit(t.view.state.tr.insertText("你", start, start + 2));
    t.sync.compositionEnded();
    t.pause();
    expect(t.commits).toHaveLength(1);
    expect(t.text()).toBe("Cli你ck Save in the window");
    expect(t.caret()).toBe(start + 1);
    expect(t.dispatched).toHaveLength(0);
  });

  it("keeps its text when the echo of what was typed before it arrives during it", () => {
    const t = setup();
    t.at("Cli");
    t.type("a");
    vi.advanceTimersByTime(500);
    t.view.composing = true;
    t.type("ka");
    t.echo();
    t.view.composing = false;
    t.sync.compositionEnded();
    t.pause();
    expect(t.text()).toBe("Cliakack Save in the window");
    expect(t.dispatched).toHaveLength(0);
  });
});

describe("a change from outside", () => {
  it("is taken in as the smallest change: a caret before it stays", () => {
    const t = setup();
    const start = t.at("Cli");
    t.sync.receive(partsToDoc([{ t: "Click " }, { t: "Save as", b: true }, { t: " in the window" }]));
    expect(t.text()).toBe("Click Save as in the window");
    expect(t.caret()).toBe(start);
    expect(t.dispatched).toHaveLength(1);
    expect(t.dispatched[0].getMeta("preventUpdate")).toBe(true);
    expect(t.dispatched[0].getMeta("addToHistory")).toBe(false);
  });

  it("moves a caret behind it along with its text", () => {
    const t = setup();
    const start = t.at("the ");
    t.sync.receive(partsToDoc([{ t: "Now click " }, { t: "Save", b: true }, { t: " in the window" }]));
    expect(t.caret()).toBe(start + "Now c".length - "C".length);
  });

  it("wins over typing that was not committed yet, and a later undo and redo both arrive", () => {
    const t = setup();
    t.at("Cli");
    t.type("a");
    t.sync.receive(partsToDoc([{ t: "reset" }]));
    vi.advanceTimersByTime(1000);
    expect(t.commits).toHaveLength(0);
    expect(t.text()).toBe("reset");
    t.type("!");
    t.pause();
    const typed = t.text();
    const written = partsToDoc(t.parts());
    expect(t.sync.receive(partsToDoc([{ t: "reset" }]))).toBe(true);
    expect(t.text()).toBe("reset");
    expect(t.sync.receive(written)).toBe(true);
    expect(t.text()).toBe(typed);
  });

  it("that says the same as what is shown changes nothing (a cover text without its empty attributes)", () => {
    const t = setup({ schema: cover, parts: [{ t: "Title" }] });
    expect(t.sync.receive(partsToDoc([{ t: "Title" }]))).toBe(false);
    expect(t.dispatched).toHaveLength(0);
  });
});

it("makes one line of pasted text", () => {
  expect(oneLine("one \r\ntwo\n\nthree")).toBe("one two three");
});
