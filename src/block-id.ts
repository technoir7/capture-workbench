// Where in a note Obsidian will read a block id ("^abc123"). Pure text rules, no Obsidian imports.
//
// Obsidian keeps parsed sections in its metadata cache, but that lags behind unsaved typing, and an id put
// in the wrong place damages the note. So the note's current text is read instead, and anything unclear
// counts as "no place for an id".

const BLANK = /^\s*$/;
const HEADING = /^ {0,3}#{1,6}(\s|$)/;
const QUOTE = /^ {0,3}> ?/;
const CALLOUT_TITLE = /^\s*\[![^\]]+\]/;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])(?:\s+|$)/;
const RULE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const SETEXT_UNDERLINE = /^ {0,3}(?:=+|-+)\s*$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const HTML = /^\s*<[a-z/!?]/i;
// "[x]: address" and "[^1]: footnote"
const DEFINITION = /^ {0,3}\[[^\]]+\]:/;
const INDENTED = /^(?: {4}|\t| {1,3}\t)/;
const FENCE = /^(?:\s|[-*+]\s|\d+[.)]\s)*(`{3,}|~{3,})(.*)$/;
const LONE_ID = /^\^[A-Za-z0-9-]+\s*$/;

/** The line whose end can hold an id for the block at line `n`, or null when an id there would not work. */
export function blockIdLine(lines: string[], n: number): number | null {
  const start = frontmatterEnd(lines);
  if (n < start) return null;
  const found = placeInBody(lines.slice(start), n - start);
  return found === null ? null : found + start;
}

/** Number of lines the note's properties take, 0 when it has none. */
function frontmatterEnd(lines: string[]): number {
  if (!/^---\s*$/.test(lines[0] ?? "")) return 0;
  const close = lines.findIndex((l, i) => i > 0 && /^---\s*$/.test(l));
  return close < 0 ? 0 : close + 1;
}

function placeInBody(lines: string[], n: number): number | null {
  if (BLANK.test(lines[n]) || LONE_ID.test(lines[n]) || closedToText(lines)[n] || isInHtml(lines, n)) return null;
  if (QUOTE.test(lines[n])) return placeInQuote(lines, n);
  if (startsOtherBlock(lines[n]) || isIndentedCode(lines, n)) return null;

  let first = n;
  while (first > 0 && !LIST_ITEM.test(lines[first]) && continuesText(lines[first - 1])) first--;
  let last = n;
  while (last + 1 < lines.length && continuesText(lines[last + 1]) && !LIST_ITEM.test(lines[last + 1])) last++;
  // Text right below a quote is often still part of it.
  if (first > 0 && QUOTE.test(lines[first - 1])) return null;
  if (!endsText(lines[last + 1], LIST_ITEM.test(lines[first]))) return null;
  const block = lines.slice(first, last + 1);
  return block.some(isTableDivider) ? null : last;
}

/** A quote or callout is one block; its id goes on its last line, when that line is ordinary text. */
function placeInQuote(lines: string[], n: number): number | null {
  let first = n;
  while (first > 0 && QUOTE.test(lines[first - 1])) first--;
  let last = n;
  while (last + 1 < lines.length && QUOTE.test(lines[last + 1])) last++;
  const after = loneIdAfter(lines, last);
  if (after !== null) return after;
  // Text right below a quote belongs to it, but only sometimes, so don't guess where it ends.
  if (last + 1 < lines.length && !BLANK.test(lines[last + 1])) return null;
  const inner = lines.slice(first, last + 1).map((l) => l.replace(QUOTE, ""));
  if (CALLOUT_TITLE.test(inner[inner.length - 1])) return null;
  return placeInBody(inner, inner.length - 1) === inner.length - 1 ? last : null;
}

function loneIdAfter(lines: string[], last: number): number | null {
  return BLANK.test(lines[last + 1] ?? "x") && LONE_ID.test(lines[last + 2] ?? "") ? last + 2 : null;
}

const isTableDivider = (line: string) => line.includes("|") && TABLE_DIVIDER.test(line);

const startsOtherBlock = (line: string) =>
  HEADING.test(line) || RULE.test(line) || SETEXT_UNDERLINE.test(line) || HTML.test(line) || DEFINITION.test(line);

/** Whether the line after some text really ends it. Many blocks don't unless an empty line comes first. */
function endsText(next: string | undefined, inList: boolean): boolean {
  if (next === undefined || BLANK.test(next) || HEADING.test(next) || QUOTE.test(next) || FENCE.test(next)) return true;
  if (SETEXT_UNDERLINE.test(next)) return false; // makes the text above it a heading
  // Only a bullet or "1." can start a list straight after a paragraph.
  return RULE.test(next) || (inList ? LIST_ITEM : /^\s*(?:[-*+]|1[.)])\s+\S/).test(next);
}

/** An html block runs to the next empty line, taking in whatever is written right below it. */
function isInHtml(lines: string[], n: number): boolean {
  for (let i = n; i >= 0 && !BLANK.test(lines[i]); i--) if (HTML.test(lines[i])) return true;
  return false;
}

const continuesText = (line: string) =>
  !BLANK.test(line) && !QUOTE.test(line) && !FENCE.test(line) && !startsOtherBlock(line) && !/^\s*(?:\$\$|%%)/.test(line);

/** Four spaces make code, unless they carry on a paragraph or sit inside a list. */
function isIndentedCode(lines: string[], n: number): boolean {
  if (!INDENTED.test(lines[n])) return false;
  let up = n - 1;
  while (up >= 0 && (BLANK.test(lines[up]) || INDENTED.test(lines[up]))) up--;
  if (up >= 0 && LIST_ITEM.test(lines[up])) return false;
  return up < 0 || BLANK.test(lines[up + 1]) || !continuesText(lines[up]);
}

/** Marks each line inside, opening or closing a code fence, maths, comment or multi-part html block. */
function closedToText(lines: string[]): boolean[] {
  let closes: ((line: string) => boolean) | null = null;
  return lines.map((line) => {
    if (closes) {
      if (closes(line)) closes = null;
      return true;
    }
    if (QUOTE.test(line)) return false; // read on its own by placeInQuote
    const fence = line.match(FENCE);
    if (fence && !(fence[1][0] === "`" && fence[2].includes("`"))) {
      const closing = new RegExp(`^\\s*${fence[1][0]}{${fence[1].length},}\\s*$`);
      closes = (l) => closing.test(l);
      return true;
    }
    for (const mark of ["$$", "%%"]) {
      const count = line.split(mark).length - 1;
      if (count % 2 === 1) {
        closes = (l) => (l.split(mark).length - 1) % 2 === 1;
        return true;
      }
      if (count > 0 && line.trimStart().startsWith(mark)) return true;
    }
    if (line.includes("<!--") && !line.includes("-->")) {
      closes = (l) => l.includes("-->");
      return true;
    }
    const raw = line.match(/^\s*<(pre|script|style|textarea)\b/i);
    if (raw && !line.toLowerCase().includes(`</${raw[1].toLowerCase()}>`)) {
      const end = `</${raw[1].toLowerCase()}>`;
      closes = (l) => l.toLowerCase().includes(end);
      return true;
    }
    return false;
  });
}
