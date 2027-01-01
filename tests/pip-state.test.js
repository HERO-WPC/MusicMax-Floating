// The floating window's pure helpers and a few architectural guards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function load() {
  const ctx = {};
  ctx.globalThis = ctx;
  vm.runInNewContext(readFileSync(new URL("../content/pip-state.js", import.meta.url), "utf8"), ctx);
  return ctx.SGL.pipState;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("pip state: before the first timed line, the first line is next", () => {
  const { windowItems } = load();
  const lines = [{ t: 0, text: "one" }, { t: 1, text: "two" }];
  assert.deepEqual(plain(windowItems(lines, -1)), {
    previous: null,
    current: null,
    next: { line: lines[0], index: 0 },
  });
});

test("pip state: previous/current/next around an index", () => {
  const { windowItems } = load();
  const lines = [{ t: 0, text: "one" }, { t: 1, text: "two" }, { t: 2, text: "three" }];
  assert.deepEqual(plain(windowItems(lines, 0)), { previous: null, current: { line: lines[0], index: 0 }, next: { line: lines[1], index: 1 } });
  assert.deepEqual(plain(windowItems(lines, 1)), {
    previous: { line: lines[0], index: 0 },
    current: { line: lines[1], index: 1 },
    next: { line: lines[2], index: 2 },
  });
  assert.deepEqual(plain(windowItems(lines, 2)), { previous: { line: lines[1], index: 1 }, current: { line: lines[2], index: 2 }, next: null });
});

test("pip state: indices clamp, and no lines is empty", () => {
  const { windowItems } = load();
  const lines = [{ text: "one" }, { text: "two" }];
  assert.equal(windowItems(lines, 99).current.index, 1);
  assert.equal(windowItems(lines, -99).current, null);
  assert.deepEqual(plain(windowItems([], 2)), { previous: null, current: null, next: null });
});

test("pip state: clock and progress are defensive", () => {
  const { formatClock, progressFraction } = load();
  assert.equal(formatClock(0), "00:00");
  assert.equal(formatClock(138), "02:18");
  assert.equal(formatClock(242.9), "04:02");
  assert.equal(formatClock(3723), "1:02:03");
  assert.equal(formatClock(-4), "00:00");
  assert.equal(formatClock(undefined), "00:00");
  assert.equal(progressFraction(30, 120), 0.25);
  assert.equal(progressFraction(999, 120), 1);
  assert.equal(progressFraction(10, 0), 0);
});

test("floating window owns no second lyrics engine or playback timer", () => {
  const src = readFileSync(new URL("../content/pip.js", import.meta.url), "utf8");
  assert.ok(!/setInterval|sendMessage|LyricsList/.test(src), "pip.js must only render the state it is given");
  assert.match(src, /pagehide/);
  assert.match(src, /removeEventListener/);
  assert.match(src, /onClose/);
});

test("manifest loads pip-state before pip and no removed modules", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  const scripts = manifest.content_scripts[0].js;
  assert.ok(scripts.includes("content/pip-state.js"));
  assert.ok(scripts.indexOf("content/pip-state.js") < scripts.indexOf("content/pip.js"));
  for (const removed of ["content/ambient.js", "content/sparkles.js", "content/share.js"]) {
    assert.ok(!scripts.includes(removed), `${removed} should not be loaded`);
  }
});

test("pip state: the shared slot model keeps an empty current line and neighbours aligned", () => {
  const { slotModel } = load();
  const data = [
    { t: 0, text: "" },
    { t: 15, text: "one" },
    { t: 20, text: "two" },
  ];
  const model = slotModel({
    data,
    translation: ["", "One", "Two"],
    active: 0,
    synced: true,
    showNeighbors: true,
  });
  assert.deepEqual(plain(model), {
    previous: { show: false, text: "♪", translation: "", index: null, empty: true },
    current: { show: true, text: "♪", translation: "", index: 0, empty: false },
    next: { show: true, text: "one", translation: "One", index: 1, empty: false },
  });
  assert.deepEqual(plain(slotModel({ data, translation: ["", "one", "two"], active: 1, synced: true, showNeighbors: false }).next), {
    show: false,
    text: "two",
    translation: "",
    index: 2,
    empty: false,
  });
});

test("pip state: the native lyric window is centered and configurable", () => {
  const { lineWindow } = load();
  const data = [{ text: "one" }, { text: "two" }, { text: "three" }, { text: "four" }, { text: "five" }];
  const translation = ["一", "二", "三", "四", "五"];
  const rows = lineWindow({ data, translation, active: 2, synced: true, count: 5 });
  assert.deepEqual(
    plain(rows.map((row) => [row.role, row.index, row.text, row.translation, row.empty, row.show])),
    [
      ["previous", 0, "one", "一", false, true],
      ["previous", 1, "two", "二", false, true],
      ["current", 2, "three", "三", false, true],
      ["next", 3, "four", "四", false, true],
      ["next", 4, "five", "五", false, true],
    ]
  );
});

test("pip state: the lyric window clips at the edges and keeps an empty current placeholder", () => {
  const { lineWindow } = load();
  const data = [{ text: "one" }, { text: "two" }, { text: "three" }];
  assert.deepEqual(
    plain(lineWindow({ data, active: 0, synced: true, count: 5 }).map((row) => [row.role, row.index])),
    [
      ["current", 0],
      ["next", 1],
      ["next", 2],
    ]
  );
  const before = lineWindow({ data, active: -1, synced: true, count: 3 });
  assert.equal(before.length, 3);
  assert.deepEqual(plain(before.map((row) => [row.role, row.index, row.text, row.empty, row.show])), [
    ["current", null, "♪", true, true],
    ["next", 0, "one", false, true],
    ["next", 1, "two", false, true],
  ]);
  assert.deepEqual(plain(lineWindow({ data: [], active: 2, synced: true, count: 3 }).map((row) => [row.role, row.index])), [
    ["current", null],
  ]);
});

test("pip state: the three-slot model and the native window use the same active rows", () => {
  const { lineWindow, slotModel } = load();
  const data = [{ text: "one" }, { text: "two" }, { text: "three" }, { text: "four" }];
  const model = slotModel({ data, translation: [], active: 2, synced: true, showNeighbors: true });
  const rows = lineWindow({ data, translation: [], active: 2, synced: true, count: 3 });
  assert.deepEqual(
    plain([model.previous.index, model.current.index, model.next.index]),
    plain(rows.map((row) => row.index))
  );
  assert.deepEqual(plain(rows.map((row) => row.role)), ["previous", "current", "next"]);
});
