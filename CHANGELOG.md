# Changelog

Newest first. Versions 3.6.1 to 3.6.3 shipped together as 3.6.3.

MusicMax Floating 0.1.0 是基于上游 MusicMax 3.7.0（commit `b254faa`）的精简分支。
上游历史保留在下方，用于署名和追溯。

## 0.1.2 — 2027-01-02
- 修复自动匹配把同歌手的另一首歌当作当前歌曲的问题：此前“歌手匹配 2 分 + 时长接近 1 分”
  就能达到通过线，歌名完全不同的候选也会被采用。现在时长只在歌名和歌手都匹配后加分，
  自动匹配必须同时匹配歌名与歌手。
- 展示已保存歌词前会校验其歌名和歌手是否对应当前歌曲；旧版本存下的错配结果会自动重新
  查询，手动选择的歌词不受影响。
- 查询版本标记升到 5，扩展版本升到 0.1.2；Node 测试 145 项通过。

## 0.1.1 — 2027-01-02
- 修复更新扩展后仍沿用旧查询逻辑或旧纯文本缓存的问题：没有时间轴或未找到的缓存现在会在扩展
  版本或查询版本变化时自动重查；纯文本结果最多保留 3 天，之后自动再查。带时间轴的歌词和
  手动选择的歌词继续保留。
- 后台启动日志会显示已加载的扩展版本和缓存版本，便于确认扩展是否真的重载。
- Node 测试 141 项通过。

## 0.1.0 — 2027-01-02
- 重做 Document Picture-in-Picture 悬浮窗：紧凑深色歌词视图，显示上一句、当前句、下一句、
  当前句译文、来源、已播放/总时长和进度条；窗口只渲染内容脚本算好的状态。
- 新增悬浮窗背景不透明度、字号、显示前后句设置，以及“恢复默认设置”。
- 界面汉化为简体中文；设置、弹窗、欢迎页、歌词视图、手动搜索、错误提示和悬浮窗全部使用中文。
- 移除环境光、卡拉 OK 填充、罗马音、星光特效、歌词图片分享、全屏歌词和“始终使用 MusicMax 歌词”，
  以及对应的模块、设置、样式、消息处理和测试。
- 保留 LRCLIB、可选的 Genius 和网易云音乐、手动“歌词不对？”选择、缓存、播放同步、翻译，
  以及 Spotify 没有歌词时使用的页面歌词视图和侧栏卡片。
- 新增 `content/pip-state.js` 和 Node 回归测试，覆盖浮窗窗口切片、时钟、进度以及生命周期/清单约束。
- 修复长前奏歌曲中悬浮窗当前行/译文提前一行的问题：页面视图和浮窗现在共用
  `content/lyrics-state.js` 的显示行（包括前奏占位行）。
- 悬浮窗使用 `preferInitialWindowPlacement` 并尝试自动缩回 420×280；无法缩小时，
  内容改为居中紧凑卡片，并在窗口过大时显示“缩到 420×280”按钮。默认面板不透明度
  降为 78%，可调范围 35–100%。
- 明确记录浏览器限制：Edge/Wayland 的 Document PiP 外框、地址栏和窗口底色由浏览器
  绘制，CSS 无法让桌面真正透出或隐藏地址栏；这些限制仍适用于浏览器回退窗口。
- 新增可选的原生悬浮窗伴侣：Tauri 2 + Native Messaging，真正透明、无系统标题栏、置顶、初始
  420×280，可拖动和手动缩放，不抢焦点；支持关闭、打开设置，以及点击歌词跳转。扩展在
  host 缺失或启动失败时回退到 Document PiP。原生 host 需单独构建安装，扩展 zip 不包含
  原生二进制。
- 原生窗口默认启用极简透明模式：默认只显示当前句（有译文时带译文），背景完全透明，
  隐藏标题、进度、底部信息和按钮。关闭极简后恢复完整卡片，`floatingOpacity` 和
  “显示前后句”只作用于完整卡片。
- 原生窗口可以手动缩小到 160×44；大小和位置写入 `window.json`，下次打开自动恢复。
- 极简模式新增 `nativeLineCount`：可在 1/3/5/7 行之间切换，默认 1 行（只显示当前句）。
  多行歌词围绕当前句显示，仍保持透明极简样式；任意可见行都可以点击跳转。行窗口与浏览器
  回退共用 `lineWindow`/`slotModel`，字号同时作用于极简和完整卡片。窗口大小仍可直接拖动
  调整并保存。
- 修复部分歌曲只显示纯文本歌词、不会随时间滚动的问题：LRCLIB 同一首歌有多个上传版本时，
  现在同分优先选择带时间轴的版本，并优先选择时长最接近当前播放的版本。旧的纯文本缓存会在
  下次播放时自动重新检查一次；手动选择的歌词不受影响。
- 修复繁体/简体元数据不一致时仍会选中纯文本歌词的问题（例如 Spotify 的「羅大佑 - 京城夜」
  与 LRCLIB 的简体「罗大佑」条目）：标题/歌手匹配和 LRCLIB 查询现在会同时尝试原名称和
  简体名称；缓存键保持原样，旧的纯文本缓存会自动重查一次。
- 修复 44px 等极矮原生窗口里当前句和译文被裁切的问题：高度不超过 80px 时只显示当前句，
  强制单行并在超长时省略，译文暂时隐藏；拉高窗口即可恢复。
- 修复原生悬浮窗冷启动稍慢时只打开浏览器悬浮窗的问题：host 首次启动实测约 7.6 秒，
  原来 5 秒的等待会在窗口就绪前断开连接。现在最多等待 20 秒；若仍超时，页面会提示再按一次
  P 打开浏览器悬浮窗。
- Hyprland 推荐窗口规则加入 `pin = true`，原生悬浮窗切换工作区后仍保持显示；不需要时
  删掉该字段即可。当前 KoolDots 配置和文档已同步。
- Hyprland 0.57 会在窗口外侧画自己的 2px 边框、阴影和背景模糊，仅靠网页 CSS 无法
  去掉。要得到真正只剩歌词的窗口，需要给 `Musicmax-floating` 加一条窗口规则
  （`border_size = 0`、`no_shadow = true`、`no_blur = true`）；仓库不会自动改用户的
  合成器配置，具体写法见 README 和 `native/README.md`。
- 原生窗口与浏览器回退共用 `slotModel` 和 `pip.snapshot()`，继续使用
  `lyrics-state.js` 的显示行，避免两套当前行/译文逻辑。
- 面板不透明度改用新键 `floatingOpacity`（默认 78，旧 `pipOpacity` 不沿用），因为旧值
  是针对不透明浏览器窗口调的；新增原生桥、Tauri host 和安装脚本。
- Node 测试 140 项通过；Edge 158 + Hyprland 的浏览器与原生窗口检查记录在
  `docs/browser-check.md`。

## Upstream MusicMax history

## Unreleased
- README: the "Chrome users" badge said "not found"; it now shows a number typed in by hand (98).
- License: PolyForm Noncommercial 1.0.0 (was MIT). Free for non-commercial use with credit; making money from it needs a paid license. Added CONTRIBUTING.md.

## 3.7.0
- No lyrics found: "Search Genius & NetEase" is now the main button (in the big view and the pop-out), with a line on why; "Search manually" moves to second place. Only while those sources are off.
- Welcome page: a recommended switch for Genius & NetEase (asks the browser right there), a "Pop the lyrics out" section with a picture, and P in the shortcuts.
- The Genius & NetEase setting says it finds more songs.
- "How to use" link at the top of the popup reopens the welcome page.
- Welcome page opens with "Nothing to set up", and a chevron at the bottom shows there's more below until you scroll.
- Fixed: with the Queue open, the lyrics button played the next song (the Queue was taken for the Now Playing panel).
- Fixed: opening Queue or Connect to a device while MusicMax's lyrics are in the big view no longer flies Spotify's cover over them.
- Clearer current line: upcoming lines now fade too (on pale covers they were almost as white as the current line). New setting "Fade other lines": Light (the old look), Medium (default), Strong.

## 3.6.5
- Fixed: when the player bar can't be read, artists from the browser's media info stay one name instead of being split at commas ("Tyler, The Creator" was searched as "Tyler" and could get another song's lyrics). The startup check now also reports a missing title or artist.
- Fixed: opening the big lyrics view from the sidebar card showed Spotify's cover (and its Credits and queue) for up to a second before the lyrics. The lyrics now go in as Spotify builds the view, and Spotify's flying-cover animation is skipped when the view opens for MusicMax's lyrics.
- Fixed: the player bar's song info wasn't found since Spotify renamed it ("now-playing-widget-v2"), so the title and artists came only from the browser's media info, which splits a name like "Tyler, The Creator" into two artists. Both the old and new names are now recognized.
- Dev: `npm run e2e:play -- <track>` plays a song in Brave with the unpacked extension and prints a text timeline of MusicMax's state and `[SGL]` console lines; `--clear-cache` clears saved lyrics first. `npm run e2e:login` signs in once. Its `view=` column shows whether the lyrics view is open. Not in the store zip.

## 3.6.4
- Clicking Spotify's lines in the pop-out jumps the song to that line.

## 3.6.3
- What's new: dot on the toolbar icon, dismissible card and "See what's new" link in the popup.
- Pop-out shows Spotify's lines, following its highlight, when those are the better lyrics and are on the page.
- Always-use: Spotify's lyrics stay over plain (untimed) lyrics, with a note saying why.
- Light on Spotify's lyrics now follows what's on screen; its setting is no longer greyed out.
- One automatic retry for brief connection failures.
- Fixed: view flickering on lookup retries with Always-use on.

## 3.6.2
- Text size setting applies to Spotify's own lyrics.
- Always-use: Spotify's lyrics hidden from the start of a song; "Loading lyrics…" shows right away.
- With Genius & NetEase on, plain LRCLIB lyrics also check those sources for a synced version.
- Note when Always-use falls back to Spotify's lyrics.

## 3.6.1
- Every translation outcome shows a message, in the big view, sidebar card and pop-out.
- Stalled translator downloads stop after 30 s and offer "Try again".
- 25 translation languages (added 11, checked against real Chrome). Detection for Indonesian, Vietnamese, Bengali, Tamil, Telugu.
- Translation size setting.

## 3.6.0 (tag v3.6.0)
- Pop-out lyrics window, with its button next to the mic and the P shortcut.
- Mic opens lyrics inside Spotify's Now Playing view; closing returns to where you were.
- Sync button, styled like Spotify's.
- New popup look; rate, feedback and uninstall forms.
- No glow on videos. Lyrics looked up sooner after a song change.

## 3.5.x (tags v3.5.0 to v3.5.3)
- Karaoke fill follows each song's own pace.
- Genius & NetEase as automatic fallback when turned on.
- Secret section, welcome page. Full screen stays up across songs.
- Always-use: view stays up between songs; closing MusicMax closes Spotify's lyrics too.

## 3.0 to 3.4 (tags v3.0.0 to v3.4.0)
- Native lyrics through the mic, lyrics tab and sidebar card; LRCLIB, Genius and NetEase; cache.
- Synced lyrics, ambient light, karaoke, translation, romanization, sharing a line, settings panel.
