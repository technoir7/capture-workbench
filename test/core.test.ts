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
  toEmbed,
} from "../src/core.ts";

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
