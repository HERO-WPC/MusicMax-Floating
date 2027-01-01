// Install the optional native floating window and register its Native Messaging host
// with Edge/Chrome/Chromium. The extension itself keeps Document PiP as the fallback.
//
//   npm run native:install
//   npm run native:install -- --extension-id <store-id>
//
// The default extension id is the id Chrome/Edge give the unpacked extension in this
// repository. A packaged extension gets a different id; pass each one explicitly.
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const HOST = "com.musicmax.floating";
const INSTALL_DIR = join(homedir(), ".local", "lib", "musicmax-floating");
const INSTALLED_BIN = join(INSTALL_DIR, "musicmax-floating");

export const BROWSER_DIRS = {
  edge: join(homedir(), ".config", "microsoft-edge"),
  chrome: join(homedir(), ".config", "google-chrome"),
  chromium: join(homedir(), ".config", "chromium"),
};

export function unpackedExtensionId(path) {
  const hash = createHash("sha256").update(path).digest("hex").slice(0, 32);
  return [...hash].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
}

export function hostManifest(binary, extensionIds) {
  return {
    name: HOST,
    description: "MusicMax Floating native window",
    path: binary,
    type: "stdio",
    allowed_origins: [...new Set(extensionIds)].map((id) => `chrome-extension://${id}/`),
  };
}

function argument(name) {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : null;
}

function collect(name) {
  const values = [];
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] !== name) continue;
    const value = process.argv[i + 1];
    if (value) values.push(...value.split(",").filter(Boolean));
  }
  return values;
}

function browserTargets() {
  const requested = collect("--browser");
  const names = requested.length ? requested : Object.keys(BROWSER_DIRS).filter((name) => existsSync(BROWSER_DIRS[name]));
  const unknown = names.filter((name) => !BROWSER_DIRS[name]);
  if (unknown.length) throw new Error(`unknown browser: ${unknown.join(", ")} (use edge, chrome or chromium)`);
  return names.map((name) => ({ name, dir: BROWSER_DIRS[name] }));
}

function sourceBinary() {
  const explicit = argument("--binary");
  const candidates = explicit
    ? [resolve(explicit)]
    : [
        join(root, "native", "target", "release", "musicmax-floating"),
        join(root, "native", "target", "debug", "musicmax-floating"),
      ];
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error("no native binary: run `npm run native:build` first (Rust + Tauri prerequisites)");
  }
  return found;
}

function uninstall(targets) {
  rmSync(INSTALL_DIR, { recursive: true, force: true });
  for (const { dir } of targets) {
    const file = join(dir, "NativeMessagingHosts", `${HOST}.json`);
    if (existsSync(file)) rmSync(file);
  }
  console.log("native host removed");
  for (const { name } of targets) console.log(`  ${name}: ${join(BROWSER_DIRS[name], "NativeMessagingHosts", `${HOST}.json`)}`);
}

function install() {
  const manifestPath = join(root, "manifest.json");
  const extensionManifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (!extensionManifest.permissions?.includes("nativeMessaging")) {
    throw new Error("manifest.json is missing the nativeMessaging permission");
  }

  const explicitIds = collect("--extension-id");
  const extensionIds = explicitIds.length ? explicitIds : [unpackedExtensionId(root)];
  const targets = browserTargets();
  if (!targets.length) {
    throw new Error("no Chromium browser config found (looked for Edge, Chrome and Chromium)");
  }

  const from = sourceBinary();
  mkdirSync(INSTALL_DIR, { recursive: true });
  // Replace atomically so an already running window (which holds the old executable
  // open) keeps working; its next launch uses the new binary.
  const staging = `${INSTALLED_BIN}.new-${process.pid}`;
  copyFileSync(from, staging);
  chmodSync(staging, 0o755);
  renameSync(staging, INSTALLED_BIN);

  const manifest = hostManifest(INSTALLED_BIN, extensionIds);
  for (const { dir } of targets) {
    const folder = join(dir, "NativeMessagingHosts");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${HOST}.json`), JSON.stringify(manifest, null, 2) + "\n");
  }

  const size = (statSync(INSTALLED_BIN).size / (1024 * 1024)).toFixed(1);
  console.log(`native host installed: ${INSTALLED_BIN} (${size} MB)`);
  console.log(`extension id${extensionIds.length > 1 ? "s" : ""}: ${extensionIds.join(", ")}`);
  for (const { name, dir } of targets) console.log(`  ${name}: ${join(dir, "NativeMessagingHosts", `${HOST}.json`)}`);
  console.log("Reload MusicMax in the browser's extension page, then refresh the Spotify tab.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes("--uninstall")) uninstall(browserTargets());
    else install();
  } catch (err) {
    console.error(`native install failed: ${err.message}`);
    process.exit(1);
  }
}
