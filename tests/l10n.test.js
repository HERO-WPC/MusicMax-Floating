// Localization guards: the 0.1 interface is Simplified Chinese, while provider ids stay
// stable for cache/source logic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function loadCore() {
  const ctx = {
    globalThis: null,
    chrome: {
      runtime: { getManifest: () => ({ version: "0.1.0" }) },
      storage: {
        local: { get: async () => ({ settings: {} }) },
        onChanged: { addListener: () => {} },
      },
    },
    addEventListener: () => {},
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(readFileSync(new URL("../content/core.js", import.meta.url), "utf8"), ctx);
  return ctx.SGL;
}

test("provider ids keep stable names in logic but display in Chinese", () => {
  const { sourceName } = loadCore();
  assert.equal(sourceName("LRCLIB"), "LRCLIB");
  assert.equal(sourceName("Genius"), "Genius");
  assert.equal(sourceName("NetEase"), "网易云音乐");
  assert.equal(sourceName("Spotify"), "Spotify");
});

test("manifest and extension pages declare the Chinese UI", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  assert.match(manifest.name, /Spotify 悬浮歌词/);
  assert.match(manifest.description, /精简分支/);
  for (const file of ["../popup/popup.html", "../welcome/welcome.html"]) {
    const html = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(html, /lang="zh-CN"/);
  }
  assert.match(readFileSync(new URL("../popup/popup.html", import.meta.url), "utf8"), /Spotify Web 悬浮歌词/);
  assert.match(readFileSync(new URL("../welcome/welcome.html", import.meta.url), "utf8"), /MusicMax Floating 已就绪/);
});
