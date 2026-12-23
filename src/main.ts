import { App, Editor, MarkdownView, Menu, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, normalizePath } from "obsidian";
import {
  CaptureError,
  type Item,
  appendLine,
  buildItem,
  ensureBlockId,
  headingSubpath,
  nearestHeading,
  newBlockId,
  normalizeWorkbenchPath,
  stripBlockId,
} from "./core.ts";
import { blockIdLine } from "./block-id.ts";

interface Settings {
  workbenchPath: string;
  prefix: string;
  copyWithLink: boolean;
}

const DEFAULTS: Settings = { workbenchPath: "Workbench.md", prefix: "- ", copyWithLink: true };

type Target = "note" | "heading" | "block";
type Action = { id: string; name: string; target: Target | "line"; embed: boolean };

const ACTIONS: Action[] = [
  { id: "link-note", name: "Link current note", target: "note", embed: false },
  { id: "embed-note", name: "Embed current note", target: "note", embed: true },
  { id: "link-heading", name: "Link current heading", target: "heading", embed: false },
  { id: "embed-heading", name: "Embed current heading", target: "heading", embed: true },
  { id: "link-block", name: "Link current line (block)", target: "block", embed: false },
  { id: "embed-block", name: "Embed current line (block)", target: "block", embed: true },
  { id: "copy-line", name: "Copy current line", target: "line", embed: false },
];

export default class CaptureWorkbench extends Plugin {
  settings: Settings = { ...DEFAULTS };

  async onload() {
    this.settings = { ...DEFAULTS, ...(await this.loadData()) };
    this.addSettingTab(new WorkbenchSettingTab(this.app, this));

    for (const action of ACTIONS) {
      this.addCommand({
        id: action.id,
        name: action.name,
        editorCheckCallback: (checking, editor, view) => {
          if (!(view instanceof MarkdownView) || !view.file) return false;
          if (!checking) void this.capture(action, editor, view.file);
          return true;
        },
      });
    }
    this.addCommand({ id: "open", name: "Open workbench", callback: () => void this.openWorkbench() });
    this.addCommand({
      id: "insert",
      name: "Insert workbench contents at cursor",
      editorCallback: (editor) => void this.insertContents(editor),
    });
    this.addCommand({ id: "clear", name: "Clear workbench", callback: () => this.confirmClear() });
    this.addRibbonIcon("hammer", "Open workbench", () => void this.openWorkbench());

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu: Menu, editor: Editor, view) => {
        if (!(view instanceof MarkdownView) || !view.file) return;
        const file = view.file;
        for (const action of ACTIONS) {
          menu.addItem((item) =>
            item.setTitle(`Workbench: ${action.name.toLowerCase()}`).setSection("workbench").setIcon("hammer")
              .onClick(() => void this.capture(action, editor, file)),
          );
        }
      }),
    );
  }

  get workbenchPath(): string {
    return normalizePath(normalizeWorkbenchPath(this.settings.workbenchPath));
  }

  async capture(action: Action, editor: Editor, file: TFile) {
    try {
      // Checked before itemFor, which may write a block id into the source line.
      if (file.path === this.workbenchPath) throw new CaptureError("this note is the workbench itself");
      const item = this.itemFor(action, editor, file);
      const bench = await this.getOrCreateWorkbench();
      await this.app.vault.process(bench, (content) => appendLine(content, buildItem(item, this.settings.prefix)));
      new Notice(`Added to ${bench.basename}`);
    } catch (e) {
      new Notice(`Workbench: ${(e as Error).message}`);
      if (!(e instanceof CaptureError)) throw e;
    }
  }

  itemFor(action: Action, editor: Editor, file: TFile): Item {
    const line = editor.getCursor().line;
    const link = (subpath?: string) => this.app.fileManager.generateMarkdownLink(file, this.workbenchPath, subpath);

    if (action.target === "note") return { kind: action.embed ? "embed" : "link", link: link() };
    const heading = nearestHeading(
      (this.app.metadataCache.getFileCache(file)?.headings ?? []).map((h) => ({
        line: h.position.start.line,
        heading: h.heading,
      })),
      line,
    );
    if (action.target === "heading") {
      if (heading === null) throw new CaptureError("no heading above the cursor");
      return { kind: action.embed ? "embed" : "link", link: link(headingSubpath(heading)) };
    }

    const text = editor.getLine(line);
    const idLine = blockIdLine(editor.getValue().split("\n"), line);
    if (action.target === "line") {
      // In code "a ^b" is not a block id, so only strip one where Obsidian would read one.
      const copied = idLine === null ? text : stripBlockId(text);
      if (!this.settings.copyWithLink) return { kind: "text", text: copied };
      // Properties, code, tables and headings can't hold an id, so link to the nearest heading, or the note.
      const source = idLine === null ? link(heading === null ? undefined : headingSubpath(heading)) : this.linkToBlock(editor, idLine, link);
      return { kind: "text", text: copied, link: source };
    }
    if (!text.trim()) throw new CaptureError("cannot link to an empty line");
    if (idLine === null) throw new CaptureError("Obsidian can't link to this kind of line. Link the heading or the note instead");
    return { kind: action.embed ? "embed" : "link", link: this.linkToBlock(editor, idLine, link) };
  }

  /** Links to the block ending at idLine, first writing an id there if it has none. */
  linkToBlock(editor: Editor, idLine: number, link: (subpath: string) => string): string {
    const text = editor.getLine(idLine);
    const { line, id } = ensureBlockId(text, () => newBlockId());
    if (line !== text) editor.setLine(idLine, line);
    return link("#^" + id);
  }

  async getOrCreateWorkbench(): Promise<TFile> {
    const path = this.workbenchPath;
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) return existing;
    if (existing) throw new Error(`${path} exists but is a folder`);
    const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    if (folder && !this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
    return this.app.vault.create(path, "");
  }

  async openWorkbench() {
    await this.app.workspace.getLeaf(false).openFile(await this.getOrCreateWorkbench());
  }

  async insertContents(editor: Editor) {
    const bench = await this.getOrCreateWorkbench();
    editor.replaceSelection(await this.app.vault.read(bench));
  }

  confirmClear() {
    new ConfirmModal(this.app, `Clear everything in ${this.workbenchPath}?`, async () => {
      const bench = await this.getOrCreateWorkbench();
      await this.app.vault.process(bench, () => "");
      new Notice("Workbench cleared");
    }).open();
  }
}

class ConfirmModal extends Modal {
  constructor(app: App, private message: string, private onConfirm: () => Promise<void>) {
    super(app);
  }

  onOpen() {
    this.contentEl.createEl("p", { text: this.message });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((b) =>
        b.setButtonText("Clear").setWarning().onClick(async () => {
          this.close();
          await this.onConfirm();
        }),
      );
  }

  onClose() {
    this.contentEl.empty();
  }
}

class WorkbenchSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: CaptureWorkbench) {
    super(app, plugin);
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    const save = () => this.plugin.saveData(this.plugin.settings);
    new Setting(containerEl)
      .setName("Workbench note")
      .setDesc("Path of the note that collects your captures. Created when first needed.")
      .addText((t) =>
        t.setPlaceholder(DEFAULTS.workbenchPath).setValue(this.plugin.settings.workbenchPath).onChange(async (v) => {
          this.plugin.settings.workbenchPath = v;
          await save();
        }),
      );
    new Setting(containerEl)
      .setName("Line prefix")
      .setDesc('Text put before each capture, such as "- " for a bullet. Leave empty for none.')
      .addText((t) =>
        t.setValue(this.plugin.settings.prefix).onChange(async (v) => {
          this.plugin.settings.prefix = v;
          await save();
        }),
      );
    new Setting(containerEl)
      .setName("Link copied lines to their source")
      .setDesc("When copying a line, add a link back to it (this adds a block id to the source, where Obsidian allows one).")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.copyWithLink).onChange(async (v) => {
          this.plugin.settings.copyWithLink = v;
          await save();
        }),
      );
  }
}
