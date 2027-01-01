// "Lyrics" card in the Now Playing sidebar, like Spotify's own: a short preview that
// follows the song, "Show more" to read further, and buttons for settings and the big view.

(() => {
  const SGL = globalThis.SGL;
  const { el, iconButton } = SGL;

  SGL.createCard = ({ onOpenView, onSettings, onSeek }) => {
    let expanded = false;
    const root = el("div", "sgl-card");

    const header = el("div", "sgl-card-header");
    const actions = el("div", "sgl-actions");
    actions.append(
      iconButton("gear", "歌词设置", () => onSettings()),
      iconButton("expand", "打开歌词视图", () => onOpenView())
    );
    header.append(el("h2", "sgl-card-title", "歌词"), actions);

    const body = el("div", "sgl-card-body");
    const list = new SGL.LyricsList({ className: "sgl-card-lines", anchor: 0.2, onSeek });
    list.attachScroller(body);
    body.append(list.root);

    const footer = el("div", "sgl-card-footer");
    const more = el("button", "sgl-more", "展开");
    more.type = "button";
    more.addEventListener("click", () => setExpanded(!expanded));
    footer.append(more);
    const note = SGL.noteBar();
    root.append(header, note, body, footer);

    function setExpanded(on) {
      expanded = on;
      body.classList.toggle("sgl-expanded", on);
      more.textContent = on ? "收起" : "展开";
      if (!on) body.scrollTop = 0;
      requestAnimationFrame(() => list.recenter());
    }

    return {
      root,
      list,
      setNote: note.set,
      collapse: () => setExpanded(false),
      // Put the card first in the sidebar column (or take it out).
      place(column) {
        if (!column) return root.remove();
        if (column.firstElementChild !== root) {
          column.prepend(root);
          requestAnimationFrame(() => list.recenter());
        }
      },
      remove: () => root.remove(),
      isPlaced: () => root.isConnected,
    };
  };
})();
