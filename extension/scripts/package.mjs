/**
 * Package the built extension into a Chrome-Web-Store-ready zip.
 *
 * CWS requires manifest.json at the ROOT of the zip, so we zip the CONTENTS of dist/ (not the folder).
 * Runs the esbuild build first, verifies the manifest version matches package.json, then zips.
 * Cross-platform: uses PowerShell Compress-Archive on Windows, `zip` elsewhere.
 */
import { execSync } from "node:child_process";
import { readFileSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { platform } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

// 1. Version must be a single source of truth: package.json === manifest.json.
if (pkg.version !== manifest.version) {
  console.error(
    `✖ version mismatch: package.json ${pkg.version} !== manifest.json ${manifest.version}. ` +
      `Bump both to the same value before packaging.`,
  );
  process.exit(1);
}

// 2. Build.
console.log("Building…");
execSync("node build.mjs", { cwd: root, stdio: "inherit" });
if (!existsSync(join(dist, "manifest.json"))) {
  console.error("✖ dist/manifest.json missing — build did not produce a loadable extension.");
  process.exit(1);
}

// 3. Zip the CONTENTS of dist/ (manifest at zip root).
const zipName = `innovation-digest-v${pkg.version}.zip`;
const zipPath = join(root, zipName);
rmSync(zipPath, { force: true });

console.log(`Zipping dist/* → ${zipName}`);
if (platform() === "win32") {
  // Compress-Archive with dist\* keeps files at the archive root.
  const ps = `Compress-Archive -Path '${join(dist, "*")}' -DestinationPath '${zipPath}' -Force`;
  execSync(`powershell -NoProfile -Command "${ps}"`, { stdio: "inherit" });
} else {
  execSync(`cd "${dist}" && zip -r -X "${zipPath}" .`, { stdio: "inherit", shell: "/bin/bash" });
}

console.log(`\n✓ Packaged ${zipName} (upload this to the Chrome Web Store).`);
