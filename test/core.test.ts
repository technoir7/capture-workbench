import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CaptureError,
  appendLine,
  buildItem,
  ensureBlockId,
  headingSubpath,
  nearestHeading,
  newBlockId,
  normalizeWorkbenchPath,
  stripBlockId,
  toEmbed,
} from "../src/core.ts";
import { blockIdLine } from "../src/block-id.ts";

test("link item gets the configured prefix", () => {
  assert.equal(buildItem({ kind: "link", link: "[[Note]]" }, "- "), "- [[Note]]");
});

test("embed item turns a wikilink into an embed", () => {
  assert.equal(buildItem({ kind: "embed", link: "[[Note#Heading]]" }, "- "), "- ![[Note#Heading]]");
});

test("embed item turns a markdown link into an embed", () => {
  assert.equal(toEmbed("[Note](Note.md)"), "![Note](Note.md)");
});

test("toEmbed refuses something that is not a link", () => {
  assert.throws(() => toEmbed("Note"), /not a link/);
});

test("text item keeps the text and adds the prefix", () => {
  assert.equal(buildItem({ kind: "text", text: "an idea" }, "- "), "- an idea");
});

test("text item drops its own list marker so the prefix is not doubled", () => {
  assert.equal(buildItem({ kind: "text", text: "  - an idea" }, "- "), "- an idea");
  assert.equal(buildItem({ kind: "text", text: "* [ ] a task" }, "- "), "- [ ] a task");
  assert.equal(buildItem({ kind: "text", text: "3. third" }, "- "), "- third");
});

test("text item keeps its list marker when the prefix is empty", () => {
  assert.equal(buildItem({ kind: "text", text: "- an idea" }, ""), "- an idea");
});

test("text item with a source link appends the link", () => {
  assert.equal(
    buildItem({ kind: "text", text: "an idea", link: "[[Note#^abc123]]" }, "- "),
    "- an idea [[Note#^abc123]]",
  );
});

test("empty text is rejected", () => {
  assert.throws(() => buildItem({ kind: "text", text: "   " }, "- "), /empty/);
});

test("appendLine adds to an empty note", () => {
  assert.equal(appendLine("", "- [[A]]"), "- [[A]]\n");
});

test("appendLine adds a newline when the note does not end with one", () => {
  assert.equal(appendLine("# Bench\n- [[A]]", "- [[B]]"), "# Bench\n- [[A]]\n- [[B]]\n");
});

test("appendLine does not add a blank line when the note ends with a newline", () => {
  assert.equal(appendLine("- [[A]]\n", "- [[B]]"), "- [[A]]\n- [[B]]\n");
});

test("ensureBlockId reuses an existing block id", () => {
  assert.deepEqual(ensureBlockId("some text ^abc-1", () => "zzz"), { line: "some text ^abc-1", id: "abc-1" });
});

test("ensureBlockId adds a new block id when there is none", () => {
  assert.deepEqual(ensureBlockId("some text", () => "x1y2z3"), { line: "some text ^x1y2z3", id: "x1y2z3" });
});

test("ensureBlockId trims trailing spaces before adding the id", () => {
  assert.deepEqual(ensureBlockId("some text   ", () => "x1y2z3"), { line: "some text ^x1y2z3", id: "x1y2z3" });
});

test("ensureBlockId refuses an empty line", () => {
  assert.throws(() => ensureBlockId("   ", () => "x"), /empty line/);
});

test("newBlockId gives 6 lowercase letters or digits", () => {
  const values = [0, 0.5, 0.999];
  let i = 0;
  const id = newBlockId(() => values[i++ % values.length]);
  assert.match(id, /^[a-z0-9]{6}$/);
});

test("normalizeWorkbenchPath adds .md and strips leading slashes", () => {
  assert.equal(normalizeWorkbenchPath("/Inbox/Bench"), "Inbox/Bench.md");
  assert.equal(normalizeWorkbenchPath("Workbench.md"), "Workbench.md");
});

test("normalizeWorkbenchPath falls back to Workbench.md for a blank name", () => {
  assert.equal(normalizeWorkbenchPath("  "), "Workbench.md");
});

test("nearestHeading picks the last heading at or above the cursor", () => {
  const hs = [{ line: 0, heading: "Intro" }, { line: 5, heading: "Method" }, { line: 9, heading: "Results" }];
  assert.equal(nearestHeading(hs, 7), "Method");
  assert.equal(nearestHeading(hs, 5), "Method");
  assert.equal(nearestHeading(hs, 0), "Intro");
});

test("nearestHeading returns null above the first heading", () => {
  assert.equal(nearestHeading([{ line: 3, heading: "A" }], 1), null);
  assert.equal(nearestHeading([], 4), null);
});

test("headingSubpath removes characters Obsidian links cannot hold", () => {
  assert.equal(headingSubpath("Plan #2 | draft [v1] ^x"), "#Plan 2 draft v1 x");
  assert.equal(headingSubpath("Simple"), "#Simple");
});

test("everyday slips are CaptureErrors so the plugin can show them without logging a crash", () => {
  assert.throws(() => buildItem({ kind: "text", text: " " }, "- "), CaptureError);
  assert.throws(() => ensureBlockId("", () => "x"), CaptureError);
  assert.throws(() => toEmbed("Note"), (e) => !(e instanceof CaptureError));
});

// Where Obsidian 1.13.7 reads a block id, checked in a scratch vault on 2026-12-22. Anywhere else an id is
// plain text: the link goes nowhere, and in the cases below that return null it also damages the note.
const spot = (note: string, line: number) => blockIdLine(note.split("\n"), line);

test("a block id goes at the end of the whole paragraph, not the cursor's line", () => {
  assert.equal(spot("one line", 0), 0);
  assert.equal(spot("a\nb\nc\n\nnext", 0), 2);
  assert.equal(spot("a\nb\n# Heading", 0), 1);
});

test("a list item holds its own id, after any wrapped lines", () => {
  const list = "- a\n- b\n  more b\n  - child\n- [ ] task";
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => spot(list, n)), [0, 2, 2, 3, 4]);
});

test("a quote or callout takes the id on its last line", () => {
  assert.equal(spot("> one\n> two\n\nnext", 0), 1);
  assert.equal(spot("> [!note] Title\n> body", 0), 1);
});

test("a quote that ends in code, a table or its own title takes no id", () => {
  assert.equal(spot("> text\n> ```\n> code\n> ```", 0), null);
  assert.equal(spot("> | a |\n> |---|\n> | 1 |", 0), null);
  assert.equal(spot("> [!note] Title", 0), null);
});

test("properties take no id", () => {
  const note = "---\ntitle: My note\ntags: [a]\n---\nbody";
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => spot(note, n)), [null, null, null, null, 4]);
});

test("code, maths, comments and html take no id, fences included", () => {
  assert.deepEqual([0, 1, 2, 4].map((n) => spot("```js\na = b\n```\n\nafter", n)), [null, null, null, 4]);
  assert.deepEqual([0, 1, 2, 3].map((n) => spot("~~~~\n~~~\n~~~~\nafter", n)), [null, null, null, 3]);
  assert.deepEqual([0, 1, 2, 4].map((n) => spot("$$\nx=1\n$$\n\nafter", n)), [null, null, null, 4]);
  assert.deepEqual([0, 1, 2, 4].map((n) => spot("%%\nhidden\n%%\n\nafter", n)), [null, null, null, 4]);
  assert.deepEqual([0, 1, 2, 4].map((n) => spot("<div>\nhi\n</div>\n\nafter", n)), [null, null, null, 4]);
  assert.equal(spot("para\n\n    code", 2), null);
});

test("tables, headings, rules, footnotes and link definitions take no id", () => {
  assert.deepEqual([0, 1, 2].map((n) => spot("| a | b |\n|---|---|\n| 1 | 2 |", n)), [null, null, null]);
  assert.equal(spot("# Plan", 0), null);
  assert.deepEqual([0, 1].map((n) => spot("Title\n===", n)), [null, null]);
  assert.equal(spot("text\n\n---\n\ntext", 2), null);
  assert.equal(spot("[^1]: note", 0), null);
  assert.equal(spot("[x]: https://example.com", 0), null);
});

test("an empty line takes no id", () => {
  assert.equal(spot("a\n\nb", 1), null);
});

test("an id on a line of its own is reused", () => {
  assert.equal(spot("> one\n> two\n\n^abc123\n", 0), 3);
  assert.deepEqual(ensureBlockId("^abc123", () => "zzz"), { line: "^abc123", id: "abc123" });
});

test("a copied line leaves its block id behind", () => {
  assert.equal(stripBlockId("an idea ^abc123"), "an idea");
  assert.equal(stripBlockId("2^10 is 1024"), "2^10 is 1024");
});
