// Pure text rules for the workbench. No Obsidian imports here, so they test without the app.

export type Item =
  | { kind: "link"; link: string }
  | { kind: "embed"; link: string }
  | { kind: "text"; text: string; link?: string };

// Bullets, numbered items and checkboxes: "- ", "* ", "+ ", "3. ", optionally followed by "[ ] ".
const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;
const BLOCK_ID = /(?:^|\s)\^([A-Za-z0-9-]+)$/;
const DEFAULT_PATH = "Workbench.md";

// A slip the user can fix (wrong cursor spot, empty line). Shown as a notice, not logged as a crash.
export class CaptureError extends Error {}

export function toEmbed(link: string): string {
  if (link.startsWith("[[") || link.startsWith("[")) return "!" + link;
  throw new Error(`not a link: ${link}`);
}

export function buildItem(item: Item, prefix: string): string {
  if (item.kind === "link") return prefix + item.link;
  if (item.kind === "embed") return prefix + toEmbed(item.link);
  const text = item.text.trim();
  if (!text) throw new CaptureError("cannot add an empty line to the workbench");
  // With a list prefix, the line's own marker would double up ("- - idea").
  const body = prefix.trim() ? text.replace(LIST_MARKER, "") : text;
  return prefix + body + (item.link ? " " + item.link : "");
}

export function appendLine(content: string, line: string): string {
  if (content === "") return line + "\n";
  return (content.endsWith("\n") ? content : content + "\n") + line + "\n";
}

export function ensureBlockId(line: string, makeId: () => string): { line: string; id: string } {
  const trimmed = line.trimEnd();
  if (!trimmed.trim()) throw new CaptureError("cannot link to an empty line");
  const existing = trimmed.match(BLOCK_ID);
  if (existing) return { line: trimmed, id: existing[1] };
  const id = makeId();
  return { line: `${trimmed} ^${id}`, id };
}

/** The line without its block id: a copy that kept it would give two lines the same id. */
export function stripBlockId(line: string): string {
  return line.trimEnd().replace(BLOCK_ID, "");
}

export function newBlockId(random: () => number = Math.random): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let id = "";
  for (let i = 0; i < 6; i++) id += chars[Math.floor(random() * chars.length) % chars.length];
  return id;
}

export function normalizeWorkbenchPath(name: string): string {
  const cleaned = name.trim().replace(/^\/+/, "");
  if (!cleaned) return DEFAULT_PATH;
  return cleaned.toLowerCase().endsWith(".md") ? cleaned : cleaned + ".md";
}

export function nearestHeading(headings: { line: number; heading: string }[], cursorLine: number): string | null {
  let found: string | null = null;
  for (const h of headings) if (h.line <= cursorLine) found = h.heading;
  return found;
}

// Obsidian drops these from heading links, so a link that keeps them would not resolve.
export function headingSubpath(heading: string): string {
  return "#" + heading.replace(/[#|^[\]]/g, " ").replace(/\s+/g, " ").trim();
}
