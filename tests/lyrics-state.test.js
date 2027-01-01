// The page view and the floating window must use the same display rows, including the
// intro-break row that caused an off-by-one highlight in the PiP.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function load() {
  const ctx = {};
  ctx.globalThis = ctx;
  vm.runInNewContext(readFileSync(new URL("../content/lyrics-state.js", import.meta.url), "utf8"), ctx);
  return ctx.SGL.lyricsState;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("synced lyrics with a long intro get one shared intro row", () => {
  const { displayLines } = load();
  const result = { synced: true, lines: [{ t: 5, text: "one" }, { t: 9, text: "two" }] };
  assert.deepEqual(plain(displayLines(result)), [{ t: 0, text: "" }, { t: 5, text: "one" }, { t: 9, text: "two" }]);
  assert.equal(result.lines.length, 2, "the lookup result must not be mutated");
});

test("no intro row for immediate lyrics, plain lyrics or an empty list", () => {
  const { displayLines } = load();
  assert.deepEqual(plain(displayLines({ synced: true, lines: [{ t: 2, text: "one" }] })), [{ t: 2, text: "one" }]);
  assert.deepEqual(plain(displayLines({ synced: false, lines: [{ t: 5, text: "one" }] })), [{ t: 5, text: "one" }]);
  assert.deepEqual(plain(displayLines({ synced: true, lines: [] })), []);
  assert.deepEqual(plain(displayLines(null)), []);
});

test("manifest loads the display-row helper before the views that use it", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  const scripts = manifest.content_scripts[0].js;
  assert.ok(scripts.includes("content/lyrics-state.js"));
  assert.ok(scripts.indexOf("content/lyrics-state.js") < scripts.indexOf("content/lyrics.js"));
  assert.ok(scripts.indexOf("content/lyrics-state.js") < scripts.indexOf("content/pip.js"));
});

test("main gives the PiP the same display rows as the page view", () => {
  const src = readFileSync(new URL("../content/main.js", import.meta.url), "utf8");
  assert.match(src, /const displayLines = view\.list\.data;/);
  assert.match(src, /pip\.render\(\{ result, loading: current\?\.loading, lines: displayLines \}\)/);
});
