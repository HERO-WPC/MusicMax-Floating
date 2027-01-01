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

  // A centered slice of synced rows for the native window. Keeping the window at
  // an odd count lets the current line sit in the middle. Before the first timed
  // line the empty current placeholder comes first, followed by upcoming rows.
  function lineWindow({ data, translation, active, synced, count = 1 } = {}) {
    const rows = Array.isArray(data) ? data : [];
    const trans = Array.isArray(translation) ? translation : [];
    let n = Math.trunc(Number(count) || 1);
    if (!Number.isFinite(n)) n = 1;
    n = Math.max(1, Math.min(9, n));
    if (n % 2 === 0) n += 1;

    const rowFor = (index, role) => {
      const has = index != null && index >= 0 && index < rows.length;
      const line = has ? rows[index] : null;
      const original = line ? line.text || "♪" : "♪";
      const tr = has ? trans[index] || "" : "";
      return {
        role,
        show: true,
        text: original,
        translation: tr === original ? "" : tr,
        index: has ? index : null,
        empty: !line,
      };
    };

    const current = clampIndex(rows, active);
    if (current < 0) {
      const out = [rowFor(null, "current")];
      out[0].show = !!synced;
      for (let i = 0; i < rows.length && out.length < n; i++) out.push(rowFor(i, "next"));
      return out;
    }

    const radius = (n - 1) / 2;
    const start = Math.max(0, current - radius);
    const end = Math.min(rows.length - 1, current + radius);
    const out = [];
    for (let i = start; i <= end; i++) {
      out.push(rowFor(i, i === current ? "current" : i < current ? "previous" : "next"));
    }
    return out;
  }

  // The three-slot view for the browser PiP and legacy native payload. Native
  // multi-row output uses lineWindow directly; both start from the same active line
  // and display rows.
  function slotModel({ data, translation, active, synced, showNeighbors = true } = {}) {
    const rows = lineWindow({ data, translation, active, synced, count: 3 });
    const current = rows.find((row) => row.role === "current") || null;
    const previous = rows.filter((row) => row.role === "previous").at(-1) || null;
    const next = rows.find((row) => row.role === "next") || null;
    const adapt = (row, show) =>
      row
        ? { show: !!show, text: row.text, translation: row.translation, index: row.index, empty: row.empty }
        : { show: false, text: "♪", translation: "", index: null, empty: true };
    return {
      previous: adapt(previous, showNeighbors),
      current: adapt(current, current?.show),
      next: adapt(next, showNeighbors),
    };
  }

  SGL.pipState = { clampIndex, windowItems, lineWindow, formatClock, progressFraction, slotModel };
})();
