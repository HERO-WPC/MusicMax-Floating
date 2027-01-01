// Floating lyrics: a compact always-on-top Document Picture-in-Picture window.
// Chrome/Edge only. It does not fetch, parse or time lyrics itself: main.js gives it the
// already computed lines, active index, translations, source and playback progress.
//
// The window is intentionally small: previous/current/next lyric, current translation,
// source and elapsed/total time. No cover, ambient background, play buttons or karaoke.

(() => {
  const SGL = globalThis.SGL;
  const { el, iconButton } = SGL;

  const supported = "documentPictureInPicture" in window;
  const SIZE = { width: 420, height: 280 };

  SGL.createPip = ({ onSeek, onOpen, onClose, onSettings, onReturn }) => {
    let win = null;
    let keyHandler = null;
    let pageHandler = null;
    let resizeHandler = null;
    let showNeighbors = true;
    let mode = "empty"; // empty | ours | mirror
    let synced = false;
    let lines = []; // [{ t?, text }] for our lyrics
    let mirrorTexts = []; // [{ text }] mirrored from Spotify's page
    let mirrorPress = null;
    let translation = [];
    let mirrorTranslation = [];
    let active = -2; // -2: not set yet, -1: before the first timed line
    let viewKind = "status"; // status | synced | plain
    let sourceText = "";
    let statusText = "";
    let trackData = { title: "", artists: [] };
    let settingsState = { opacity: 0.78, fontScale: 1, minimal: false, lineCount: 1 };
    let noteState = null;
    let noteTimer = 0;
    let progressData = { position: 0, duration: 0, fraction: 0, time: "00:00" };
    const listeners = new Set();

    function emit() {
      for (const listener of [...listeners]) {
        try {
          listener();
        } catch {}
      }
    }

    const root = el("div", "sgl-pip");
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "MusicMax 悬浮歌词");

    const head = el("div", "sgl-pip-head");
    const brand = el("div", "sgl-pip-brand", "MUSICMAX");
    const actions = el("div", "sgl-pip-actions");
    const compactBtn = iconButton("collapse", "缩到 420×280", () => {
      try {
        win?.resizeTo(SIZE.width, SIZE.height);
      } catch {}
    });
    const gearBtn = iconButton("gear", "打开 MusicMax 设置", () => onSettings?.());
    const returnBtn = iconButton("return", "返回 Spotify", () => (onReturn ? onReturn() : close()));
    const closeBtn = iconButton("close", "关闭悬浮歌词", () => close());
    actions.append(compactBtn, gearBtn, returnBtn, closeBtn);
    head.append(brand, actions);

    const track = el("div", "sgl-pip-track");
    const title = el("span", "sgl-pip-title");
    const sep = el("span", "sgl-pip-sep", " · ");
    const artist = el("span", "sgl-pip-artist");
    track.append(title, sep, artist);
    track.hidden = true;

    const note = SGL.noteBar();
    note.classList.add("sgl-pip-note");

    const lyrics = el("div", "sgl-pip-lyrics");
    const windowBox = el("div", "sgl-pip-window");
    const plainBox = el("div", "sgl-pip-plain");
    plainBox.hidden = true;
    const status = el("div", "sgl-pip-status");
    status.hidden = true;
    status.setAttribute("role", "status");

    const slots = {};
    for (const name of ["previous", "current", "next"]) {
      const button = el("button", `sgl-pip-line is-${name}`);
      button.type = "button";
      const orig = el("span", "sgl-pip-orig");
      const trans = el("span", "sgl-pip-trans");
      trans.hidden = true;
      button.append(orig, trans);
      button.hidden = true;
      button.addEventListener("click", () => pressSlot(name));
      windowBox.append(button);
      slots[name] = { button, orig, trans, index: null };
    }
    lyrics.append(windowBox, plainBox, status);

    const bar = el("div", "sgl-pip-progress");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", "播放进度");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    const fill = el("i");
    bar.append(fill);

    const foot = el("div", "sgl-pip-foot");
    const source = el("span", "sgl-pip-source");
    const time = el("span", "sgl-pip-time", "00:00");
    foot.append(source, time);

    root.append(head, track, note, lyrics, bar, foot);

    // ---------- rendering ----------

    function setSource(text) {
      const value = text || "";
      sourceText = value;
      if (source.textContent !== value) source.textContent = value;
      source.hidden = !value;
    }

    function setStatusText(text) {
      const value = text || "";
      statusText = value;
      if (status.textContent !== value) status.textContent = value;
      status.hidden = !value;
    }

    function showStatus(text) {
      viewKind = "status";
      windowBox.hidden = true;
      plainBox.hidden = true;
      setStatusText(text);
    }

    function showWindow() {
      viewKind = "synced";
      setStatusText("");
      windowBox.hidden = false;
      plainBox.hidden = true;
    }

    function showPlain() {
      viewKind = "plain";
      setStatusText("");
      windowBox.hidden = true;
      plainBox.hidden = false;
    }

    function setTranslation(node, text, original) {
      const value = text && text !== original ? text : "";
      node.textContent = value;
      node.hidden = !value;
    }

    function pressIndex(index) {
      if (index == null || !Number.isFinite(Number(index))) return;
      const at = Math.trunc(Number(index));
      if (mode === "mirror") {
        if (at >= 0 && at < mirrorTexts.length) mirrorPress?.(at);
      } else if (mode === "ours") {
        const line = lines[at];
        if (line?.t != null) onSeek?.(line.t);
      }
    }

    function pressSlot(name) {
      const index = slots[name].index;
      if (index != null) pressIndex(index);
    }

    function clickable(index) {
      if (mode === "mirror") return !!mirrorPress;
      if (mode === "ours" && synced) return lines[index]?.t != null;
      return false;
    }

    function renderSlots() {
      const data = mode === "mirror" ? mirrorTexts : lines;
      const trans = mode === "mirror" ? mirrorTranslation : translation;
      const model = SGL.pipState.slotModel({ data, translation: trans, active, synced, showNeighbors });
      for (const name of ["previous", "current", "next"]) {
        const slot = slots[name];
        const entry = model[name];
        slot.button.hidden = !entry.show;
        slot.index = entry.index;
        if (!entry.show) continue;
        slot.orig.textContent = entry.text;
        setTranslation(slot.trans, entry.translation, entry.text);
        slot.button.dataset.index = entry.index != null ? String(entry.index) : "";
        slot.button.disabled = entry.index == null || !clickable(entry.index);
        slot.button.setAttribute("aria-label", entry.index == null ? "暂无当前歌词" : entry.text);
      }
    }

    function renderPlain() {
      plainBox.replaceChildren(
        ...lines.map((line, index) => {
          const row = el("div", "sgl-pip-plain-line");
          const original = line.text || "♪";
          row.append(el("span", "sgl-pip-orig", original));
          const t = translation[index];
          if (t && t !== original) row.append(el("span", "sgl-pip-trans", t));
          if (!line.text) row.classList.add("is-break");
          return row;
        })
      );
    }

    function updateTranslation() {
      if (mode === "ours") {
        if (synced) renderSlots();
        else renderPlain();
      } else if (mode === "mirror") renderSlots();
    }

    // ---------- calls from main.js ----------

    // displayLines is the same line array the page view uses, including its intro-break
    // row. Using it here keeps the active index and translations in step with that view.
    function render({ result, loading, lines: displayLines } = {}) {
      mode = "ours";
      synced = false;
      lines = [];
      translation = [];
      active = -2;
      setSource("");
      if (loading || !result) {
        showStatus("正在加载歌词…");
        emit();
        return;
      }
      if (result.status === "found") {
        lines = displayLines || SGL.lyricsState.displayLines(result);
        synced = !!result.synced;
        setSource(result.source ? `${SGL.sourceName(result.source)}${result.manual ? " · 手动" : ""}` : "");
        if (synced) {
          showWindow();
          renderSlots();
        } else {
          showPlain();
          renderPlain();
        }
        emit();
        return;
      }
      if (result.status === "error") showStatus(`无法加载歌词：${result.error}`);
      else showStatus("没有找到这首歌的歌词。");
      emit();
    }

    // Spotify's own lines (no timing in the page). Highlight follows Spotify's active
    // line; clicking a line presses the same line in Spotify to jump there.
    function showSpotifyLines(texts, onPress) {
      mode = "mirror";
      synced = true;
      lines = [];
      mirrorTexts = (texts || []).map((text) => ({ text: text === "♪" ? "" : text }));
      mirrorTranslation = [];
      mirrorPress = onPress || null;
      active = -2;
      setSource("Spotify");
      showWindow();
      renderSlots();
      emit();
    }

    function setStatus(text) {
      mode = "empty";
      synced = false;
      lines = [];
      mirrorTexts = [];
      active = -2;
      setSource("Spotify");
      showStatus(text);
      emit();
    }

    function snapshot() {
      const base = {
        v: 1,
        mode,
        synced,
        track: { title: trackData.title, artists: [...trackData.artists] },
        source: sourceText,
        note: noteState
          ? { text: noteState.text || "", button: noteState.button || "", brief: !!noteState.brief }
          : null,
        progress: { ...progressData },
        settings: {
          opacity: settingsState.opacity,
          fontScale: settingsState.fontScale,
          showNeighbors: !!showNeighbors,
          minimal: settingsState.minimal,
          lineCount: settingsState.lineCount,
        },
      };
      if (viewKind === "synced") {
        const data = mode === "mirror" ? mirrorTexts : lines;
        const trans = mode === "mirror" ? mirrorTranslation : translation;
        const model = SGL.pipState.slotModel({ data, translation: trans, active, synced, showNeighbors });
        const lineCount = settingsState.minimal ? settingsState.lineCount : showNeighbors ? 3 : 1;
        const rows = SGL.pipState
          .lineWindow({ data, translation: trans, active, synced, count: lineCount })
          .filter((row) => row.show !== false)
          .map((row) => ({
            role: row.role,
            text: row.text,
            translation: row.translation,
            index: row.index,
            empty: row.empty,
            pressable: row.index != null && clickable(row.index),
          }));
        const view = {};
        for (const name of ["previous", "current", "next"]) {
          const item = model[name];
          view[name] = { ...item, pressable: item.index != null && clickable(item.index) };
        }
        return { ...base, kind: "synced", slots: view, rows };
      }
      if (viewKind === "plain") {
        return {
          ...base,
          kind: "plain",
          rows: lines.map((line, index) => ({
            text: line.text || "♪",
            translation: translation[index] || "",
            break: !line.text,
          })),
        };
      }
      return { ...base, kind: "status", status: statusText };
    }

    return {
      supported,
      isOpen: () => !!win,
      window: () => win,
      open,
      close,

      setNote(next) {
        clearTimeout(noteTimer);
        noteState = next || null;
        note.set(next);
        if (noteState?.brief) {
          noteTimer = setTimeout(() => {
            noteState = null;
            emit();
          }, 6000);
        }
        emit();
      },
      pressNote() {
        if (noteState?.button && typeof noteState.onClick === "function") noteState.onClick();
      },
      setTrack({ title: t, artists } = {}) {
        trackData = { title: t || "", artists: [...(artists || [])] };
        const artistText = trackData.artists.join(", ");
        title.textContent = trackData.title;
        artist.textContent = artistText;
        sep.hidden = artist.hidden = !artistText;
        track.hidden = !trackData.title && !artistText;
        track.title = [trackData.title, artistText].filter(Boolean).join(" · ");
        emit();
      },
      setOptions({ opacity, fontScale, showNeighbors: neighbors, minimal, lineCount } = {}) {
        if (opacity != null) {
          settingsState.opacity = opacity;
          root.style.setProperty("--sgl-pip-opacity", String(opacity));
        }
        if (fontScale != null) {
          settingsState.fontScale = fontScale;
          root.style.setProperty("--sgl-pip-scale", String(fontScale));
        }
        if (neighbors != null) showNeighbors = !!neighbors;
        if (minimal != null) settingsState.minimal = !!minimal;
        if (lineCount != null) {
          const n = Math.trunc(Number(lineCount));
          if (Number.isFinite(n)) settingsState.lineCount = Math.max(1, Math.min(9, n));
        }
        root.classList.toggle("is-no-neighbors", !showNeighbors);
        if ((mode === "ours" || mode === "mirror") && synced) renderSlots();
        emit();
      },

      snapshot,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      pressSlot,
      pressIndex,
      render,
      showSpotifyLines,
      setStatus,
      setActive(index) {
        if (!synced || (mode !== "ours" && mode !== "mirror")) return;
        const next = SGL.pipState.clampIndex(mode === "mirror" ? mirrorTexts : lines, index);
        if (next === active) return;
        active = next;
        renderSlots();
        emit();
      },
      setExtras({ trans } = {}) {
        translation = trans || [];
        if (mode === "ours") updateTranslation();
        emit();
      },
      setMirrorExtras(extras) {
        const next = extras?.trans || [];
        if (next.length === mirrorTranslation.length && next.every((v, i) => v === mirrorTranslation[i])) return;
        mirrorTranslation = next;
        updateTranslation();
        emit();
      },
      setProgress({ position, duration } = {}) {
        const fraction = SGL.pipState.progressFraction(position, duration);
        fill.style.setProperty("--sgl-pip-progress", String(fraction));
        bar.setAttribute("aria-valuenow", String(Math.round(fraction * 100)));
        const total = duration > 0 ? ` / ${SGL.pipState.formatClock(duration)}` : "";
        const text = `${SGL.pipState.formatClock(position)}${total}`;
        if (time.textContent !== text) time.textContent = text;
        bar.setAttribute("aria-valuetext", text);
        progressData = { position: Number(position) || 0, duration: Number(duration) || 0, fraction, time: text };
        emit();
      },
    };

    function bindWindowEvents() {
      keyHandler = (e) => {
        if (e.key === "Escape" || e.key.toLowerCase() === "p") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      };
      pageHandler = () => cleanupWindow();
      resizeHandler = () => updateCompactButton();
      win.addEventListener("keydown", keyHandler);
      win.addEventListener("pagehide", pageHandler);
      win.addEventListener("resize", resizeHandler);
    }

    function updateCompactButton() {
      compactBtn.hidden = !win || (win.innerWidth < 620 && win.innerHeight < 460);
    }

    function cleanupWindow() {
      if (!win) return;
      const closing = win;
      win = null;
      if (keyHandler) closing.removeEventListener("keydown", keyHandler);
      if (pageHandler) closing.removeEventListener("pagehide", pageHandler);
      if (resizeHandler) closing.removeEventListener("resize", resizeHandler);
      keyHandler = pageHandler = resizeHandler = null;
      root.remove();
      onClose?.();
    }

    async function open() {
      if (!supported) {
        const err = new Error("当前浏览器不支持文档画中画");
        err.name = "NotSupportedError";
        throw err;
      }
      if (win) {
        win.focus();
        return win;
      }
      // Must be called straight from a user gesture. requestWindow rejects when it is not.
      win = await documentPictureInPicture.requestWindow({
        ...SIZE,
        preferInitialWindowPlacement: true,
      });
      // Wayland/Edge can still reuse the opener's size for the new window. This is a
      // no-op when the requested size was honoured and a fallback when the compositor
      // ignored it. The resize is allowed while the opening gesture is still active, but
      // only once the new window has finished its initial layout.
      const opened = win;
      setTimeout(() => {
        try {
          if (win === opened) win.resizeTo(SIZE.width, SIZE.height);
        } catch {}
      }, 400);
      const doc = win.document;
      // Edge/Wayland paints the Document PiP frame itself; CSS cannot make that frame
      // transparent. Use a dark fallback so a larger window never shows a white canvas.
      doc.documentElement.style.background = "#0b0b0f";
      const link = doc.createElement("link");
      link.rel = "stylesheet";
      link.href = chrome.runtime.getURL("content.css");
      doc.head.append(link);
      doc.documentElement.lang = "zh-CN";
      doc.title = "MusicMax 悬浮歌词";
      doc.body.className = "sgl-pip-body";
      doc.body.append(root);
      bindWindowEvents();
      updateCompactButton();
      onOpen?.(win);
      return win;
    }

    function close() {
      if (win) win.close();
    }
  };
})();
