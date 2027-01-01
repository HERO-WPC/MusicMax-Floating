// "Wrong lyrics?" panel: search every source, pick the right song; the choice is saved
// for good. Lives inside the big view so it works there, embedded or as an overlay.

(() => {
  const SGL = globalThis.SGL;
  const { el, iconButton } = SGL;

  const fmt = (sec) => (sec ? `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}` : "");

  SGL.createPicker = ({ mount, onSearch, onChoose, onReset }) => {
    const root = el("div", "sgl-picker");
    root.hidden = true;

    const head = el("div", "sgl-picker-head");
    head.append(el("h2", "sgl-picker-title", "查找正确的歌词"), iconButton("close", "关闭", () => close()));

    const form = el("form", "sgl-picker-form");
    const input = el("input", "sgl-picker-input");
    input.type = "search";
    input.placeholder = "歌手和歌名";
    input.setAttribute("aria-label", "搜索歌词");
    const go = el("button", "sgl-more", "搜索");
    go.type = "submit";
    form.append(input, go);

    const status = el("div", "sgl-picker-status");
    const results = el("div", "sgl-picker-results");
    const reset = el("button", "sgl-link-btn", "回到自动匹配");
    reset.type = "button";
    reset.addEventListener("click", async () => {
      status.textContent = "正在重新查找…";
      await onReset();
      close();
    });

    root.append(head, form, status, results, reset);
    mount.append(root);

    // Keep Spotify's keyboard shortcuts (space = play/pause...) out of the search box.
    for (const type of ["keydown", "keyup", "keypress"]) {
      root.addEventListener(type, (e) => {
        if (e.key === "Escape" && type === "keydown") close();
        e.stopPropagation();
      });
    }

    let searchId = 0;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      const id = ++searchId;
      status.textContent = SGL.settings.get().extraSources
        ? "正在搜索 LRCLIB、Genius 和网易云音乐…"
        : "正在搜索 LRCLIB…";
      results.replaceChildren();
      const res = await onSearch(q);
      if (id !== searchId) return; // a newer search started
      if (res?.error) {
        status.textContent = `搜索失败：${res.error}`;
        return;
      }
      const list = res?.candidates || [];
      status.textContent = list.length ? "" : "没有结果。试试更少的词，或用原标题。";
      results.replaceChildren(...list.map(row));
    });

    function row(c) {
      const b = el("button", "sgl-picker-row");
      b.type = "button";
      const meta = [c.artist, fmt(c.duration), SGL.sourceName(c.source)].filter(Boolean).join(" · ");
      b.append(el("span", "sgl-picker-row-title", c.title), el("span", "sgl-picker-row-meta", meta));
      if (c.synced) b.append(el("span", "sgl-badge", "同步"));
      b.addEventListener("click", async () => {
        status.textContent = `正在从 ${SGL.sourceName(c.source)} 加载歌词…`;
        const res = await onChoose(c);
        if (res?.result?.status === "found") close();
        else status.textContent = res?.error ? `加载失败：${res.error}` : "这首没有歌词，换一个试试。";
      });
      return b;
    }

    function open({ query, manual }) {
      root.hidden = false;
      input.value = query;
      status.textContent = "";
      results.replaceChildren();
      reset.hidden = !manual;
      input.focus();
      form.requestSubmit();
    }

    function close() {
      searchId++;
      root.hidden = true;
    }

    return { open, close, isOpen: () => !root.hidden };
  };
})();
