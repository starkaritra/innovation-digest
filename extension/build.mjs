/**
 * Build the loadable extension into ./dist :
 *  - bundle each JS entry (background, options, popup, digest) with esbuild (flattens fast-xml-parser
 *    into the service worker, which has no module resolution or DOMParser)
 *  - copy the HTML/CSS pages, icons, and manifest into dist (flat layout)
 * Load ./dist as an unpacked extension.
 */
import * as esbuild from "esbuild";
import { cpSync, mkdirSync, rmSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, "src");
const dist = join(root, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const entries = ["background.js", "options.js", "popup.js", "digest.js"].map((f) => join(src, f));

await esbuild.build({
  entryPoints: entries,
  outdir: dist,
  bundle: true,
  format: "esm",
  target: "chrome110",
  platform: "browser",
  logLevel: "info",
});

// Copy static assets (HTML + CSS live next to their bundled JS in dist).
for (const f of readdirSync(src)) {
  if (f.endsWith(".html") || f.endsWith(".css")) cpSync(join(src, f), join(dist, f));
}
cpSync(join(root, "icons"), join(dist, "icons"), { recursive: true });
cpSync(join(root, "manifest.json"), join(dist, "manifest.json"));

console.log("\n✓ Built to ./dist — load that folder as an unpacked extension.");
