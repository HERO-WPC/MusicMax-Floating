// The big lyrics view. Two placements:
//   - overlay: covers the main area like Spotify's cinema mode (opened from the mic)
//   - embedded: inside Spotify's expanded Now Playing view, under its header (lyrics tab)
// It also hosts the "Wrong lyrics?" picker and the settings panel.

(() => {
  const SGL = globalThis.SGL;
  const { el, iconButton } = SGL;

  // The line shown in place of the lyrics. No result yet: a new song, about to be looked up.
  function statusText(result, loading) {
    if (loading || !result) return "正在加载歌词…";
    if (result.status === "notFound") return "没有找到这首歌的歌词。";
    if (result.status === "error") return `无法加载歌词：${result.error}`;
    return "";
  }

  SGL.createView = ({ onClose, onSeek, onWrongLyrics, onSearchManually, onAllowExtras, onPopOut }) => {
    const root = el("div", "sgl-view");
    root.hidden = true;

    const header = el("div", "sgl-view-header");
    const title = el("div", "sgl-view-title");
    const actions = el("div", "sgl-actions");
    const gearBtn = iconButton("gear", "歌词设置", () => toggleSettings());
    const closeBtn = iconButton("collapse", "关闭歌词", () => onClose());
    // Pop-out window: Chrome only (Document Picture-in-Picture).
    const popBtn = iconButton("popout", "悬浮歌词（P）", () => onPopOut());
    popBtn.hidden = !("documentPictureInPicture" in window);
    actions.append(gearBtn, popBtn, closeBtn);
    header.append(title, actions);

    const scroll = el("div", "sgl-view-scroll");
    const status = el("div", "sgl-status");
    const searchBtn = el("button", "sgl-more sgl-search-btn", "手动搜索");
    searchBtn.type = "button";
    searchBtn.addEventListener("click", () => onSearchManually());
    // Not found on LRCLIB and Genius & NetEase aren't allowed yet: offer them first, as the
    // main button (they find most missing songs); manual search becomes the second choice.
    const extras = el("div", "sgl-extras");
    const extrasBtn = el("button", "sgl-more sgl-extras-btn", "搜索 Genius 和网易云音乐");
    extrasBtn.type = "button";
    extrasBtn.addEventListener("click", () => onAllowExtras());
    extras.append(extrasBtn, el("p", "sgl-extras-hint", "这里很多缺失的歌词它们都有。授权一次后，MusicMax 会为每首歌自动查询。"));
    const note = SGL.noteBar();
    const list = new SGL.LyricsList({ className: "sgl-view-lines", anchor: 0.35, onSeek });
    list.attachScroller(scroll);

    const footer = el("div", "sgl-view-footer");
    const provider = el("a", "sgl-provider");
    provider.target = "_blank";
    provider.rel = "noopener noreferrer";
    const wrong = el("button", "sgl-link-btn", "歌词不对？");
    wrong.type = "button";
    wrong.addEventListener("click", () => onWrongLyrics());
    // The header (and its gear) is hidden inside Spotify's expanded view: a second way in.
    const settingsLink = el("button", "sgl-link-btn", "设置");
    settingsLink.type = "button";
    settingsLink.addEventListener("click", () => toggleSettings(true));
    footer.append(provider, wrong, settingsLink);

    scroll.append(status, extras, searchBtn, note, list.root, footer);

    // Settings panel (same controls as the toolbar popup).
    const settingsPanel = el("div", "sgl-panel sgl-settings");
    settingsPanel.hidden = true;
    const panelHead = el("div", "sgl-picker-head");
    panelHead.append(el("h2", "sgl-picker-title", "歌词设置"), iconButton("close", "关闭设置", () => toggleSettings(false)));
    const panelBody = el("div", "sgl-settings-body");
    settingsPanel.append(panelHead, panelBody);
    SGL.settings.render(panelBody);
    settingsPanel.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // tells the view's own Escape handler to stay open
      toggleSettings(false);
    });

    root.append(header, scroll, settingsPanel);
    document.body.append(root);

    function toggleSettings(force) {
      const show = force ?? settingsPanel.hidden;
      settingsPanel.hidden = !show;
      gearBtn.classList.toggle("is-on", show);
    }

    return {
      root,
      list,
      isOpen: () => !root.hidden,
      isEmbedded: () => root.classList.contains("sgl-embedded"),
      settingsOpen: () => !settingsPanel.hidden,
      toggleSettings,

      // container: Spotify's expanded view to sit inside, or null for the overlay.
      open(container) {
        if (container) {
          if (root.parentElement !== container) container.append(root);
          root.classList.add("sgl-embedded");
        } else {
          if (root.parentElement !== document.body) document.body.append(root);
          root.classList.remove("sgl-embedded");
          this.place();
        }
        const wasHidden = root.hidden;
        root.hidden = false;
        if (wasHidden) {
          scroll.scrollTop = 0;
          requestAnimationFrame(() => list.recenter());
        }
      },

      close() {
        toggleSettings(false);
        root.hidden = true;
      },

      place() {
        if (root.classList.contains("sgl-embedded")) return;
        const { top, bottom } = SGL.spotify.contentArea();
        root.style.top = `${top}px`;
        root.style.bottom = `${bottom}px`;
      },

      setNote: note.set,

      // state: { title, result, loading, extrasOff }
      render({ title: songTitle, result, loading, extrasOff }) {
        title.textContent = songTitle || "";
        const found = result?.status === "found";
        list.render(found ? result : null);
        status.textContent = statusText(result, loading);
        status.hidden = !status.textContent;
        searchBtn.hidden = loading || found || !result;
        extras.hidden = loading || result?.status !== "notFound" || !extrasOff;
        searchBtn.classList.toggle("is-secondary", !extras.hidden);
        if (found && result.url) {
          provider.textContent = `歌词来源：${SGL.sourceName(result.source)}${result.manual ? "（手动选择）" : ""}`;
          provider.href = result.url;
          provider.hidden = false;
        } else provider.hidden = true;
        wrong.hidden = !found;
      },
    };
  };
})();
