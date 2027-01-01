// content/settings.js against a fake chrome.storage, including quick successive changes,
// legacy keys and the floating-window settings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function setup(initial = {}) {
  const store = { settings: initial };
  const listeners = [];
  const slow = () => new Promise((r) => setTimeout(r, 5)); // storage is async: give races a chance
  const chrome = {
    storage: {
      local: {
        async get(key) {
          await slow();
          return { [key]: structuredClone(store[key]) };
        },
        async set(obj) {
          await slow();
          const old = store.settings;
          Object.assign(store, structuredClone(obj));
          for (const fn of listeners) fn({ settings: { oldValue: old, newValue: store.settings } }, "local");
        },
      },
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
  };
  const ctx = { chrome, navigator: { language: "fr-FR" }, structuredClone };
  ctx.globalThis = ctx;
  vm.runInNewContext(readFileSync(new URL("../content/settings.js", import.meta.url), "utf8"), ctx);
  return { settings: ctx.SGL.settings, store };
}

const items = (settings) => settings.SCHEMA.flatMap((g) => g.items);
const item = (settings, key) => items(settings).find((i) => i.key === key);

test("defaults fill in anything not saved; old feature keys are ignored", async () => {
  const { settings } = setup({ ambient: true, karaoke: true, textSize: "xl", glow: 50, secretStars: true, alwaysOurs: true });
  await settings.ready;
  const s = settings.get();
  assert.equal(s.translate, false);
  assert.equal(s.floatingOpacity, 78);
  assert.equal(s.nativeMinimal, true);
  assert.equal(s.nativeLineCount, "1");
  assert.equal(s.pipShowNeighbors, true);
  assert.equal(s.translateTo, "fr");
  for (const old of ["ambient", "karaoke", "textSize", "glow", "secretStars", "alwaysOurs"]) {
    assert.equal(s[old], undefined, `${old} should be ignored`);
  }
});

test("the old browser-PiP opacity value is not reused by the new floating window", async () => {
  const { settings } = setup({ pipOpacity: 100 });
  await settings.ready;
  assert.equal(settings.get().floatingOpacity, 78);
  assert.equal(settings.get().pipOpacity, undefined);
});

test("two quick changes are both saved (no lost update)", async () => {
  const { settings, store } = setup({ translateTo: "fr" });
  await settings.ready;
  settings.set("translate", true);
  await settings.set("pipShowNeighbors", false);
  assert.equal(store.settings.translate, true);
  assert.equal(store.settings.pipShowNeighbors, false);
  assert.equal(store.settings.translateTo, "fr"); // untouched keys survive
  assert.equal(settings.get().translate, true);
});

test("many rapid changes end in the last value", async () => {
  const { settings, store } = setup();
  await settings.ready;
  let last;
  for (let i = 55; i <= 100; i += 5) last = settings.set("floatingOpacity", i);
  await last;
  assert.equal(store.settings.floatingOpacity, 100);
});

test("listeners hear about changes", async () => {
  const { settings } = setup();
  await settings.ready;
  const seen = [];
  settings.onChange((s) => seen.push(s.pipFontSize));
  await settings.set("pipFontSize", "l");
  assert.ok(seen.includes("l"));
});

test("Genius & NetEase are off by default and only optional permissions", async () => {
  const { settings } = setup();
  await settings.ready;
  assert.equal(settings.get().extraSources, false);
  assert.equal(settings.get().source, undefined); // the old "preferred source" setting is gone
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  const extra = item(settings, "extraSources");
  assert.deepEqual([...extra.origins], manifest.optional_host_permissions);
  assert.deepEqual(manifest.host_permissions, ["https://lrclib.net/*", "https://i.scdn.co/*"]);
});

test("MusicMax starts switched on; removed Always-use is not a setting", async () => {
  const { settings, store } = setup();
  await settings.ready;
  assert.equal(settings.get().enabled, true);
  await settings.set("enabled", false);
  assert.equal(store.settings.enabled, false);
  assert.equal(settings.get().alwaysOurs, undefined);
});

test("translation: every language offered once, target follows the browser", async () => {
  const { settings } = setup();
  await settings.ready;
  assert.equal(settings.get().translate, false);
  assert.equal(settings.get().translateTo, "fr");
  const codes = settings.LANGUAGES.map(([code]) => code);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of ["id", "vi", "th", "bn", "ta", "te", "zh-Hant"]) assert.ok(codes.includes(code), code);
});

test("settings schema is limited to the 0.1 target", async () => {
  const { settings } = setup();
  await settings.ready;
  assert.deepEqual(
    Array.from(items(settings), (i) => i.key).sort(),
    ["extraSources", "floatingOpacity", "nativeLineCount", "nativeMinimal", "pipFontSize", "pipShowNeighbors", "shortcuts", "translate", "translateTo"]
  );
  const minimal = item(settings, "nativeMinimal");
  assert.equal(minimal.default, true);
  assert.match(minimal.label, /只显示歌词/);
  assert.match(minimal.hint, /背景完全透明/);
  const lines = item(settings, "nativeLineCount");
  assert.equal(lines.default, "1");
  assert.deepEqual(Array.from(lines.options, ([value]) => value), ["1", "3", "5", "7"]);
  assert.match(lines.hint, /同步歌词/);
  assert.match(lines.hint, /窗口大小/);
  const opacity = item(settings, "floatingOpacity");
  assert.deepEqual([opacity.min, opacity.max, opacity.step], [35, 100, 5]);
  assert.equal(opacity.default, 78);
  assert.deepEqual(Array.from(item(settings, "pipFontSize").options, ([value]) => value), ["s", "m", "l", "xl"]);
  assert.equal(item(settings, "pipShowNeighbors").default, true);
});

test("reset restores every default, including the master switch", async () => {
  const { settings, store } = setup({ translate: true, extraSources: true, floatingOpacity: 60, enabled: false });
  await settings.ready;
  await settings.set("pipFontSize", "xl");
  await settings.reset();
  const s = settings.get();
  assert.equal(s.translate, false);
  assert.equal(s.extraSources, false);
  assert.equal(s.floatingOpacity, 78);
  assert.equal(s.pipFontSize, "m");
  assert.equal(s.enabled, true);
  assert.equal(store.settings.floatingOpacity, 78);
});

test("settings UI is Simplified Chinese", async () => {
  const { settings } = setup();
  await settings.ready;
  assert.deepEqual(
    Array.from(settings.SCHEMA, (group) => group.group),
    ["歌词", "悬浮窗", "快捷键"]
  );
  assert.equal(item(settings, "translate").label, "在每行歌词下显示翻译");
  assert.equal(item(settings, "pipShowNeighbors").label, "显示上一句和下一句");
  assert.match(item(settings, "extraSources").label, /Genius 和网易云音乐/);
  assert.equal(settings.LANGUAGES.find(([code]) => code === "zh")[1], "中文（简体）");
});
