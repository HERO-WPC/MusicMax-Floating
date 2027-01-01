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
    let showNeighbors = true;
    let mode = "empty"; // empty | ours | mirror
    let synced = false;
    let lines = []; // [{ t?, text }] for our lyrics
    let mirrorTexts = []; // [{ text }] mirrored from Spotify's page
    let mirrorPress = null;
    let translation = [];
    let mirrorTranslation = [];
    let active = -2; // -2: not set yet, -1: before the first timed line

    const root = el("div", "sgl-pip");
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "MusicMax floating lyrics");

    const head = el("div", "sgl-pip-head");
    const brand = el("div", "sgl-pip-brand", "MUSICMAX");
    const actions = el("div", "sgl-pip-actions");
    const gearBtn = iconButton("gear", "Open MusicMax settings", () => onSettings?.());
    const returnBtn = iconButton("return", "Back to Spotify", () => (onReturn ? onReturn() : close()));
    const closeBtn = iconButton("close", "Close floating lyrics", () => close());
    actions.append(gearBtn, returnBtn, closeBtn);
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
    bar.setAttribute("aria-label", "Playback progress");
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
      if (source.textContent !== value) source.textContent = value;
      source.hidden = !value;
    }

    function setStatusText(text) {
      const value = text || "";
      if (status.textContent !== value) status.textContent = value;
      status.hidden = !value;
    }

    function showStatus(text) {
      windowBox.hidden = true;
      plainBox.hidden = true;
      setStatusText(text);
    }

    function showWindow() {
      setStatusText("");
      windowBox.hidden = false;
      plainBox.hidden = true;
    }

    function showPlain() {
      setStatusText("");
      windowBox.hidden = true;
      plainBox.hidden = false;
    }

    function setTranslation(node, text, original) {
      const value = text && text !== original ? text : "";
      node.textContent = value;
      node.hidden = !value;
    }

    function pressSlot(name) {
      const index = slots[name].index;
      if (index == null) return;
      if (mode === "mirror") mirrorPress?.(index);
      else if (mode === "ours") {
        const line = lines[index];
        if (line?.t != null) onSeek?.(line.t);
      }
    }

    function clickable(index) {
      if (mode === "mirror") return !!mirrorPress;
      if (mode === "ours" && synced) return lines[index]?.t != null;
      return false;
    }

    function renderSlots() {
      const data = mode === "mirror" ? mirrorTexts : lines;
      const trans = mode === "mirror" ? mirrorTranslation : translation;
      const items = SGL.pipState.windowItems(data, active);
      for (const name of ["previous", "current", "next"]) {
        const slot = slots[name];
        const entry = items[name];
        let show = !!entry;
        // Before the first timed line, the current slot keeps its place and shows a
        // neutral mark; the first line is offered as "next".
        if (name === "current" && !entry && synced) show = true;
        if (name !== "current" && !showNeighbors) show = false;
        slot.button.hidden = !show;
        slot.index = entry ? entry.index : null;
        if (!show) continue;
        const original = entry ? entry.line.text || "♪" : "♪";
        slot.orig.textContent = original;
        setTranslation(slot.trans, entry ? trans[entry.index] : "", original);
        slot.button.dataset.index = entry ? String(entry.index) : "";
        slot.button.disabled = !entry || !clickable(entry.index);
        slot.button.setAttribute("aria-label", entry ? original : "No current lyric");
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

    function render({ result, loading } = {}) {
      mode = "ours";
      synced = false;
      lines = [];
      translation = [];
      active = -2;
      setSource("");
      if (loading || !result) {
        showStatus("Loading lyrics…");
        return;
      }
      if (result.status === "found") {
        lines = result.lines || [];
        synced = !!result.synced;
        setSource(result.source ? `${result.source}${result.manual ? " · picked" : ""}` : "");
        if (synced) {
          showWindow();
          renderSlots();
        } else {
          showPlain();
          renderPlain();
        }
        return;
      }
      if (result.status === "error") showStatus(`Couldn't load lyrics: ${result.error}`);
      else showStatus("No lyrics found for this song.");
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
    }

    function setStatus(text) {
      mode = "empty";
      synced = false;
      lines = [];
      mirrorTexts = [];
      active = -2;
      setSource("Spotify");
      showStatus(text);
    }

    return {
      supported,
      isOpen: () => !!win,
      window: () => win,
      open,
      close,

      setNote: note.set,
      setTrack({ title: t, artists }) {
        const artistText = (artists || []).join(", ");
        title.textContent = t || "";
        artist.textContent = artistText;
        sep.hidden = artist.hidden = !artistText;
        track.hidden = !t && !artistText;
        track.title = [t, artistText].filter(Boolean).join(" · ");
      },
      setOptions({ opacity, fontScale, showNeighbors: neighbors } = {}) {
        if (opacity != null) root.style.setProperty("--sgl-pip-opacity", String(opacity));
        if (fontScale != null) root.style.setProperty("--sgl-pip-scale", String(fontScale));
        if (neighbors != null) showNeighbors = !!neighbors;
        root.classList.toggle("is-no-neighbors", !showNeighbors);
        if ((mode === "ours" || mode === "mirror") && synced) renderSlots();
      },

      render,
      showSpotifyLines,
      setStatus,
      setActive(index) {
        if (!synced || (mode !== "ours" && mode !== "mirror")) return;
        const next = SGL.pipState.clampIndex(mode === "mirror" ? mirrorTexts : lines, index);
        if (next === active) return;
        active = next;
        renderSlots();
      },
      setExtras({ trans } = {}) {
        translation = trans || [];
        if (mode === "ours") updateTranslation();
      },
      setMirrorExtras(extras) {
        const next = extras?.trans || [];
        if (next.length === mirrorTranslation.length && next.every((v, i) => v === mirrorTranslation[i])) return;
        mirrorTranslation = next;
        updateTranslation();
      },
      setProgress({ position, duration } = {}) {
        const fraction = SGL.pipState.progressFraction(position, duration);
        fill.style.setProperty("--sgl-pip-progress", String(fraction));
        bar.setAttribute("aria-valuenow", String(Math.round(fraction * 100)));
        const total = duration > 0 ? ` / ${SGL.pipState.formatClock(duration)}` : "";
        const text = `${SGL.pipState.formatClock(position)}${total}`;
        if (time.textContent !== text) time.textContent = text;
        bar.setAttribute("aria-valuetext", text);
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
      win.addEventListener("keydown", keyHandler);
      win.addEventListener("pagehide", pageHandler);
    }

    function cleanupWindow() {
      if (!win) return;
      const closing = win;
      win = null;
      if (keyHandler) closing.removeEventListener("keydown", keyHandler);
      if (pageHandler) closing.removeEventListener("pagehide", pageHandler);
      keyHandler = pageHandler = null;
      root.remove();
      onClose?.();
    }

    async function open() {
      if (!supported) {
        const err = new Error("Document Picture-in-Picture is not supported in this browser");
        err.name = "NotSupportedError";
        throw err;
      }
      if (win) {
        win.focus();
        return win;
      }
      // Must be called straight from a user gesture. requestWindow rejects when it is not.
      win = await documentPictureInPicture.requestWindow(SIZE);
      const doc = win.document;
      doc.documentElement.style.background = "#0b0b0f";
      const link = doc.createElement("link");
      link.rel = "stylesheet";
      link.href = chrome.runtime.getURL("content.css");
      doc.head.append(link);
      doc.title = "MusicMax Floating";
      doc.body.className = "sgl-pip-body";
      doc.body.append(root);
      bindWindowEvents();
      onOpen?.(win);
      return win;
    }

    function close() {
      if (win) win.close();
    }
  };
})();
