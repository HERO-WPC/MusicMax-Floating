// Native Messaging bridge behavior with a fake extension runtime.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function loadBridge(send) {
  const listeners = [];
  let closed = 0;
  const calls = [];
  const ctx = {
    SGL: {
      send: async (message) => {
        calls.push(message);
        return send(message, calls);
      },
    },
    chrome: { runtime: { onMessage: { addListener: (fn) => listeners.push(fn) } } },
    queueMicrotask,
    addEventListener: () => {},
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(readFileSync(new URL("../content/native-window.js", import.meta.url), "utf8"), ctx);
  const bridge = ctx.SGL.createNativeWindow({
    onAction: () => {},
    onClosed: () => closed++,
  });
  return { bridge, calls, listeners, closed: () => closed };
}

test("native bridge: opening sends state, updates coalesce, closed is reported once", async () => {
  const { bridge, calls, listeners, closed } = loadBridge(async (message) =>
    message.type === "nativeToggle" ? { ok: true, action: "opened" } : { ok: true }
  );
  await bridge.toggle({ kind: "status", status: "请在 Spotify 中播放歌曲。" });
  assert.equal(bridge.isOpen(), true);
  assert.equal(calls[0].type, "nativeToggle");
  assert.equal(calls.filter((c) => c.type === "nativeState").length, 1);

  bridge.update({ kind: "synced", v: 1 });
  bridge.update({ kind: "plain", v: 1 });
  await Promise.resolve();
  assert.equal(calls.filter((c) => c.type === "nativeState").at(-1).state.kind, "plain");

  for (const listener of listeners) listener({ type: "nativeClosed" });
  assert.equal(bridge.isOpen(), false);
  assert.equal(closed(), 1);
});

test("native bridge: a missing host disables the native path until reload", async () => {
  const { bridge, calls } = loadBridge(async () => ({ ok: false, reason: "no-host" }));
  const res = await bridge.toggle({ kind: "status" });
  assert.deepEqual(res, { ok: false, reason: "no-host" });
  assert.equal(bridge.isOpen(), false);
  assert.equal(bridge.isAvailable(), false);
  await bridge.toggle({ kind: "status" });
  assert.equal(calls.filter((c) => c.type === "nativeToggle").length, 1);
});

test("manifest loads the native bridge after the floating state and grants nativeMessaging", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  const scripts = manifest.content_scripts[0].js;
  assert.ok(manifest.permissions.includes("nativeMessaging"));
  assert.ok(scripts.includes("content/native-window.js"));
  assert.ok(scripts.indexOf("content/pip.js") < scripts.indexOf("content/native-window.js"));
  assert.ok(scripts.indexOf("content/native-window.js") < scripts.indexOf("content/main.js"));
});

test("native window: Tauri config keeps transparency, no frame, top and the compact size", () => {
  const tauri = JSON.parse(readFileSync(new URL("../native/tauri.conf.json", import.meta.url), "utf8"));
  const win = tauri.app.windows[0];
  assert.equal(win.width, 420);
  assert.equal(win.height, 280);
  assert.equal(win.minWidth, 160);
  assert.equal(win.minHeight, 44);
  assert.equal(win.transparent, true);
  assert.equal(win.decorations, false);
  assert.equal(win.alwaysOnTop, true);
  assert.equal(win.skipTaskbar, true);
  assert.equal(win.focus, false);
  const nativeMain = readFileSync(new URL("../native/src/main.rs", import.meta.url), "utf8");
  assert.match(nativeMain, /WindowTypeHint::Dialog/);
  assert.match(nativeMain, /set_focus_on_map\(false\)/);
  assert.match(nativeMain, /window\.json/);
  const nativeUi = readFileSync(new URL("../native/ui/style.css", import.meta.url), "utf8");
  assert.match(nativeUi, /\.card\.is-minimal/);
  assert.match(readFileSync(new URL("../native/ui/index.html", import.meta.url), "utf8"), /card is-minimal/);
});

test("native window: synced rows are configurable and presses carry the line index", () => {
  const pip = readFileSync(new URL("../content/pip.js", import.meta.url), "utf8");
  const main = readFileSync(new URL("../content/main.js", import.meta.url), "utf8");
  const nativeUi = readFileSync(new URL("../native/ui/main.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../native/ui/style.css", import.meta.url), "utf8");
  assert.match(pip, /lineWindow\(/);
  assert.match(pip, /pressIndex/);
  assert.match(pip, /kind: "synced", slots: view, rows/);
  assert.match(main, /nativeLineCount/);
  assert.match(main, /pip\.pressIndex\(action\.index\)/);
  assert.match(nativeUi, /Array\.isArray\(state\.rows\)/);
  assert.match(nativeUi, /action\(\{ type: "press", index: row\.index \}\)/);
  assert.doesNotMatch(css, /\.card\.is-minimal \.line\.is-previous/);
});

test("native window: very short minimal windows hide the translation instead of clipping", () => {
  const css = readFileSync(new URL("../native/ui/style.css", import.meta.url), "utf8");
  assert.match(css, /@media \(max-height: 80px\)/);
  assert.match(css, /\.card\.is-minimal \.line\.is-current \.orig\s*\{\s*overflow: hidden;/s);
  assert.match(css, /\.card\.is-minimal \.line\.is-current \.trans\s*\{\s*display: none !important;/s);
});
