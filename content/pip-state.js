// Pure helpers for the floating lyrics window. Kept separate from pip.js so the
// three-line window, clock formatting and neighbours can be unit-tested in Node.

(() => {
  const SGL = (globalThis.SGL = globalThis.SGL || {});

  function clampIndex(lines, index) {
    if (!lines?.length) return -1;
    if (!Number.isFinite(index)) return -1;
    if (index < 0) return -1;
    return Math.min(Math.trunc(index), lines.length - 1);
  }

  // previous/current/next line around an index. Before the first timed line, the current
  // slot is empty and the first line is offered as "next" (no faked highlight).
  function windowItems(lines, index) {
    const i = clampIndex(lines, index);
    const item = (line, at) => (line ? { line, index: at } : null);
    if (i < 0) return { previous: null, current: null, next: item(lines?.[0], 0) };
    return {
      previous: i > 0 ? item(lines[i - 1], i - 1) : null,
      current: item(lines[i], i),
      next: i + 1 < lines.length ? item(lines[i + 1], i + 1) : null,
    };
  }

  // "02:18". Hours are only shown when the song actually has them.
  function formatClock(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function progressFraction(position, duration) {
    const p = Number(position) || 0;
    const d = Number(duration) || 0;
    if (d <= 0) return 0;
    return Math.min(1, Math.max(0, p / d));
  }

  // The three visible lyric slots. The page window and the native window use this
  // exact model, so an empty current line before the first timed line and the
  // previous/next visibility cannot disagree.
  function slotModel({ data, translation, active, synced, showNeighbors = true } = {}) {
    const items = windowItems(data, active);
    const out = {};
    for (const name of ["previous", "current", "next"]) {
      const entry = items[name];
      let show = !!entry;
      if (name === "current" && !entry && synced) show = true;
      if (name !== "current" && !showNeighbors) show = false;
      const original = entry ? entry.line.text || "♪" : "♪";
      const trans = entry ? translation?.[entry.index] || "" : "";
      out[name] = {
        show,
        text: original,
        translation: trans === original ? "" : trans,
        index: entry ? entry.index : null,
        empty: !entry,
      };
    }
    return out;
  }

  SGL.pipState = { clampIndex, windowItems, formatClock, progressFraction, slotModel };
})();
