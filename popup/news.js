// The "What's new" card in the popup, and the dot on the toolbar icon that points to it.
// Announce a release by changing `id` and `items` (and `intro`, an optional first line). Bug-fix releases leave this file alone,
// so they stay silent. Used by the popup and the background worker.
globalThis.MUSICMAX_NEWS = {
  id: "0.1",
  intro: "更小、更专注的 MusicMax。",
  items: [
    "全新紧凑悬浮窗：上一句、当前句、下一句和翻译",
    "设置精简为歌词、翻译、来源和悬浮窗",
    "移除环境光、卡拉 OK、罗马音、分享和全屏",
  ],
};
