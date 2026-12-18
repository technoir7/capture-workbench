import esbuild from "esbuild";

// ES2019 keeps native classes: Obsidian 1.15 cannot load plugins whose classes were lowered to ES5.
await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  format: "cjs",
  target: "es2019",
  outfile: "main.js",
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  logLevel: "info",
});
