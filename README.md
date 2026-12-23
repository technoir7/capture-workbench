# Capture Workbench

Collect material from any note into one "workbench" note while you read, then pull it all into a
draft when you're ready to write.

Written from scratch for Obsidian 1.15 and later. It covers the job of the older Workbench plugin,
which no longer loads on Obsidian 1.15.

## Commands

All are in the command palette (so you can give them hotkeys) and in the editor's right-click menu.

- **Link / embed current note**: adds `[[Note]]` or `![[Note]]`.
- **Link / embed current heading**: links the nearest heading above the cursor.
- **Link / embed current line (block)**: adds a block id (`^abc123`) to the end of the paragraph, list
  item or quote if it has none, then links to it. Obsidian can't link to lines in properties, code,
  tables, maths, comments or HTML, so there it tells you and changes nothing.
- **Copy current line**: copies the line's text, with a link back to it (can be turned off). Where a
  line can't be linked, the link goes to the nearest heading above it, or to the note.
- **Open workbench**, **Insert workbench contents at cursor**, **Clear workbench** (asks first).

## Settings

- **Workbench note**: path of the collecting note (default `Workbench.md`; created when needed).
- **Line prefix**: put before each capture (default `- `).
- **Link copied lines to their source**: on by default.

## Privacy

Works only inside your vault. It sends nothing over the network.

## Licence

MIT

## Changes

**0.1.1**: Fixes block ids being written where they damage a note: in properties, code blocks, tables,
headings and dividers. Ids now go at the end of the paragraph or quote, where Obsidian reads them; before,
a link to the middle of one went nowhere. A copied line no longer takes its source's block id with it.
