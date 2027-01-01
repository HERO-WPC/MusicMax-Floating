(() => {
  const $ = (id) => document.getElementById(id);
  const card = $("card");
  const windowBox = $("window");
  const plainBox = $("plain");
  const statusBox = $("status");
  const track = $("track");
  const title = $("title");
  const artist = $("artist");
  const sep = $("sep");
  const source = $("source");
  const time = $("time");
  const note = $("note");
  const noteText = $("note-text");
  const noteBtn = $("note-btn");
  const progress = $("progress");
  const closeBtn = $("close");
  const settingsBtn = $("settings");
  const head = $("head");
  const lines = new Map([...document.querySelectorAll(".line")].map((node) => [node.dataset.slot, node]));

  const tauri = window.__TAURI__;
  if (!tauri?.core?.invoke || !tauri?.event?.listen) {
    statusBox.textContent = "无法连接原生窗口";
    return;
  }

  let state = null;

  function setText(node, text) {
    const value = text == null ? "" : String(text);
    if (node.textContent !== value) node.textContent = value;
  }

  function setSlot(name, slot) {
    const button = lines.get(name);
    if (!button) return;
    const show = !!slot?.show;
    button.hidden = !show;
    if (!show) return;
    const original = slot.text || "♪";
    const translation = slot.translation || "";
    button.querySelector(".orig").textContent = original;
    const trans = button.querySelector(".trans");
    trans.textContent = translation;
    trans.hidden = !translation || translation === original;
    button.disabled = !slot.pressable;
    button.setAttribute("aria-label", slot.index == null ? "暂无当前歌词" : original);
  }

  function renderPlain(rows) {
    const nodes = (rows || []).map((row) => {
      const node = document.createElement("div");
      node.className = "plain-line" + (row.break ? " is-break" : "");
      const original = document.createElement("span");
      original.className = "orig";
      original.textContent = row.text || "♪";
      node.append(original);
      if (row.translation && row.translation !== row.text) {
        const trans = document.createElement("span");
        trans.className = "trans";
        trans.textContent = row.translation;
        node.append(trans);
      }
      return node;
    });
    plainBox.replaceChildren(...nodes);
  }

  function render(next) {
    state = next || {};
    const settings = state.settings || {};
    card.classList.toggle("is-minimal", settings.minimal === true);
    if (Number.isFinite(Number(settings.opacity))) {
      document.documentElement.style.setProperty("--pip-opacity", String(Math.min(1, Math.max(0, Number(settings.opacity)))));
    }
    if (Number.isFinite(Number(settings.fontScale))) {
      document.documentElement.style.setProperty("--pip-scale", String(Math.max(0.7, Math.min(1.5, Number(settings.fontScale)))));
    }

    const trackData = state.track || {};
    const artists = Array.isArray(trackData.artists) ? trackData.artists.filter(Boolean) : [];
    setText(title, trackData.title || "");
    setText(artist, artists.join(", "));
    track.hidden = !trackData.title && !artists.length;
    sep.hidden = !(trackData.title && artists.length);

    setText(source, state.source || "");
    source.hidden = !state.source;

    const p = state.progress || {};
    const fraction = Math.max(0, Math.min(1, Number(p.fraction) || 0));
    card.style.setProperty("--pip-progress", String(fraction));
    progress.setAttribute("aria-valuenow", String(Math.round(fraction * 100)));
    setText(time, p.time || "00:00");

    const noteData = state.note;
    note.hidden = !noteData?.text;
    if (noteData?.text) {
      setText(noteText, noteData.text);
      noteBtn.hidden = !noteData.button;
      setText(noteBtn, noteData.button || "");
    }

    windowBox.hidden = true;
    plainBox.hidden = true;
    statusBox.hidden = true;

    if (state.kind === "synced") {
      windowBox.hidden = false;
      for (const name of ["previous", "current", "next"]) setSlot(name, state.slots?.[name]);
    } else if (state.kind === "plain") {
      plainBox.hidden = false;
      renderPlain(state.rows);
    } else {
      statusBox.hidden = false;
      setText(statusBox, state.status || "暂无当前歌词");
    }
  }

  function action(payload) {
    return tauri.core.invoke("send_action", { payload }).catch(() => {});
  }

  function bind() {
    closeBtn.addEventListener("click", () => {
      tauri.core.invoke("close_window").catch(() => {});
    });
    settingsBtn.addEventListener("click", () => action({ type: "settings" }));
    noteBtn.addEventListener("click", () => action({ type: "note" }));
    head.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      tauri.core.invoke("drag_window").catch(() => {});
    });
    // In minimal mode the header is gone. Let the transparent background move the
    // window; the lyric itself stays clickable.
    card.addEventListener("pointerdown", (event) => {
      if (!card.classList.contains("is-minimal")) return;
      if (event.button !== 0 || event.target.closest("button")) return;
      tauri.core.invoke("drag_window").catch(() => {});
    });
    for (const [name, button] of lines) {
      button.addEventListener("click", () => {
        if (button.disabled) return;
        action({ type: "press", slot: name });
      });
    }
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" || event.key.toLowerCase() === "p") {
        tauri.core.invoke("close_window").catch(() => {});
      }
    });
  }

  async function boot() {
    await tauri.event.listen("native-state", (event) => render(event.payload));
    bind();
    await tauri.core.invoke("ui_ready");
  }

  boot().catch((err) => {
    statusBox.hidden = false;
    statusBox.textContent = `无法连接原生窗口：${err?.message || err}`;
  });

  // A state can arrive immediately after the ready handshake; keep this for the
  // handful of UI events that only need to look at the latest payload.
  window.__musicmaxState = () => state;
})();
