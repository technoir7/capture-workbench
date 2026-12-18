# Capture Workbench

Collect material from any note into one "workbench" note while you read, then pull it all into a
draft when you're ready to write.

Written from scratch for Obsidian 1.15 and later. It covers the job of the older Workbench plugin,
which no longer loads on Obsidian 1.15.

## Commands

All are in the command palette (so you can give them hotkeys) and in the editor's right-click menu.

- **Link / embed current note**: adds `[[Note]]` or `![[Note]]`.
- **Link / embed current heading**: links the nearest heading above the cursor.
- **Link / embed current line (block)**: adds a block id (`^abc123`) to the line if it has none,
  then links to it.
- **Copy current line**: copies the line's text, with a link back to it (can be turned off).
- **Open workbench**, **Insert workbench contents at cursor**, **Clear workbench** (asks first).

## Settings

- **Workbench note**: path of the collecting note (default `Workbench.md`; created when needed).
- **Line prefix**: put before each capture (default `- `).
- **Link copied lines to their source**: on by default.

## Privacy

Works only inside your vault. It sends nothing over the network.

## Licence

MIT
