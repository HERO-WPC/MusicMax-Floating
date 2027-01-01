// The "What's new" card in the popup, and the dot on the toolbar icon that points to it.
// Announce a release by changing `id` and `items` (and `intro`, an optional first line). Bug-fix releases leave this file alone,
// so they stay silent. Used by the popup and the background worker.
globalThis.MUSICMAX_NEWS = {
  id: "0.1",
  intro: "A smaller, focused MusicMax.",
  items: [
    "New compact floating window: previous, current and next line with translation",
    "Settings now focus on lyrics, translation, sources and the floating window",
    "Removed ambient light, karaoke, romanization, sharing and fullscreen",
  ],
};
