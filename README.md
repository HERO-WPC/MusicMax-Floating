<div align="center">

<img src="icons/icon128.png" alt="MusicMax Floating" width="96" height="96">

<h1>MusicMax Floating</h1>

<p><b>为 Spotify Web 补全缺失歌词，并提供紧凑的悬浮歌词窗口。</b><br>
基于 <a href="https://github.com/Allouche-Adam/MusicMax">Allouche-Adam/MusicMax</a> 的非商业精简分支。<br>
版本 0.1.0 · 上游 MusicMax 3.7.0（commit <code>b254faa</code>）· 简体中文界面</p>

</div>

> [!NOTE]
> MusicMax Floating 是独立的非官方精简分支，与 Spotify 或上游 MusicMax 作者没有隶属或背书关系。
> 上游的 PolyForm Noncommercial 许可证和署名要求继续适用。

## 它能做什么

MusicMax Floating 保留 MusicMax 查找、同步和翻译缺失歌词的能力，并把原来的弹出窗口改成小型深色 Document Picture-in-Picture 悬浮窗。

- 识别 Spotify Web 当前歌曲。
- 自动搜索 LRCLIB；开启 Genius 和网易云音乐的可选站点授权后，用它们继续兜底。
- 保留“歌词不对？”手动搜索、手动选择和歌词缓存。
- 根据 Spotify 的播放位置文本同步当前歌词行，支持暂停、恢复和拖动进度。
- 使用 Edge/Chrome 内置翻译，在每行歌词下显示译文；目标语言可选。
- 紧凑悬浮窗显示上一句、当前句、下一句、当前句译文、歌词来源以及已播放/总时长。
- 对 Spotify 没有歌词的歌曲保留页面内歌词视图（放进 Spotify 的 Now Playing 视图，失败时覆盖在主区域）和侧栏歌词卡片。
- 保留工具栏弹窗、已保存歌词统计和调试日志。
- 界面为简体中文；歌词来源名称中的 NetEase 显示为“网易云音乐”。

0.1 移除：环境光、卡拉 OK 填充、罗马音、星光特效、歌词图片分享、全屏歌词和“始终使用 MusicMax 歌词”。对应的模块、设置、样式、消息处理和测试也一并删除。

## 环境要求

- **Chromium 浏览器：** 当前稳定版 Microsoft Edge 或 Chrome。悬浮窗和翻译依赖 Document Picture-in-Picture 与内置 Translator API。
- **Firefox：** 仍然按上游结构生成 Firefox 兼容包，但翻译和悬浮窗只在 Chromium 浏览器可用；页面内歌词、来源查询、缓存和同步逻辑保持一致。
- **Spotify：** 只支持 [open.spotify.com](https://open.spotify.com) 网页播放器，不支持 Spotify 桌面客户端。

## 从源码安装

```sh
git clone <你的 fork 地址> MusicMax-Floating
cd MusicMax-Floating
npm install
npm test
npm run package
```

然后在浏览器中加载：

1. 打开 `edge://extensions`（或 `chrome://extensions`），开启 **开发者模式**。
2. 点击 **加载已解压的扩展程序**，选择这个仓库目录。
3. 刷新 [open.spotify.com](https://open.spotify.com)。

`npm run package` 会生成：

- `dist/musicmax-floating-0.1.0.zip`：Chromium
- `dist/musicmax-floating-0.1.0-firefox.zip`：Firefox

## 使用

1. 在 Spotify Web 播放歌曲。
2. Spotify 没有歌词时，播放栏里的麦克风按钮会亮起。点击它，或按 <kbd>L</kbd>，打开 MusicMax 歌词视图。
3. 按 <kbd>P</kbd>，或点击 Spotify 麦克风旁的按钮，打开/关闭悬浮窗。悬浮窗内按 <kbd>Esc</kbd> 或 <kbd>P</kbd> 也可关闭。
4. 从歌词视图的齿轮、浏览器工具栏的 MusicMax 图标，或悬浮窗的齿轮打开设置。悬浮窗的齿轮会打开工具栏弹窗。

| 快捷键 | 作用 |
| :---: | --- |
| <kbd>L</kbd> | 打开/关闭页面内歌词 |
| <kbd>P</kbd> | 打开/关闭悬浮窗 |
| <kbd>Esc</kbd> | 关闭悬浮窗或页面内歌词 |
| 点击同步歌词行 | 跳到歌曲对应位置 |

在 Spotify 搜索框、设置面板或手动歌词搜索框里输入时，快捷键不会触发。

### 悬浮窗

- Document Picture-in-Picture 由浏览器创建。始终置顶、拖动和缩放由浏览器管理；MusicMax 没有叠加第二套原生窗口系统，也没有引入 Tauri、Rust 或 Native Messaging。
- 悬浮窗只接收 `content/main.js` 已经算好的歌词行、当前行索引、译文、来源和播放进度，不会重复查询 Spotify、解析 LRC 或另设计时器。
- 同步歌词显示上一句/当前句/下一句；无时间轴的歌词显示纯文本列表，不伪造高亮。
- 来源有时间轴时，点击歌词行会跳转；镜像 Spotify 原生歌词时，点击会交给 Spotify 跳转。
- 背景不透明度、字号和是否显示前后句都保存在设置中。

**浏览器限制：** 这不是原生 Wayland 窗口。本分支不承诺操作系统的真正鼠标穿透、固定的 Hyprland 位置、可控窗口 class 或任意窗口规则。Edge 158 + Hyprland 0.57.2 的实测记录见 [docs/browser-check.md](docs/browser-check.md)：PiP 会作为独立的浮动窗口出现，但原生标题可能继承 opener，Wayland 下初始尺寸也可能由浏览器决定。

## 歌词来源与隐私

歌曲在 **[LRCLIB](https://lrclib.net)** 上查找，这是一个开放、社区维护、带公开 API 的歌词库。

**Genius** 和 **网易云音乐（NetEase）** 默认关闭，开启时需要授予可选站点权限。开启后，LRCLIB 没有结果时会继续查询它们，也会加入手动搜索，并可能提供带时间轴的歌词。

扩展只向歌词服务发送**歌名、歌手和时长**，以及用于提取背景色的封面地址。没有账号、追踪或分析。翻译通过 Edge/Chrome 内置翻译在本机完成。设置、已保存歌词和调试日志保存在扩展存储中。完整说明见 [store/privacy-policy.md](store/privacy-policy.md)。

## 测试

```sh
npm test             # Node 单元与回归测试（Node 22+），当前 109 项
npm run test:live    # 真实查询 LRCLIB、Genius、NetEase
npm run e2e:login    # 首次登录 Spotify 测试 profile（Brave；可用 MUSICMAX_BROWSER 指向其他浏览器）
npm run e2e:play -- <track>
npm run icons        # 重绘 icons/*.png
npm run package      # 先跑测试，再生成 Chromium 和 Firefox 包
```

Node 测试覆盖来源查询、匹配、LRC、缓存、翻译辅助、设置、打包、浮窗纯函数和若干架构约束。Spotify DOM、真实播放与 Document PiP 仍需要浏览器检查；0.1 的记录在 [docs/browser-check.md](docs/browser-check.md)。真实 Spotify 账号下的完整回归可使用 `npm run e2e:login` / `npm run e2e:play`。

## 项目结构

| 路径 | 作用 |
| --- | --- |
| `manifest.json` | 扩展清单（MV3） |
| `background/index.js` | Service Worker：消息处理与模块装配 |
| `background/lookup.js` | 歌词来源查询、结果选择与调试 trace |
| `background/sources/*.js` | LRCLIB、可选 Genius、可选网易云音乐 |
| `background/match.js` | 标题清理、匹配与排序 |
| `background/lrc.js` | LRC 与纯文本解析 |
| `background/cache.js` | 歌词缓存（LRU、过期、手动选择保留） |
| `background/color.js` | 从封面提取颜色 |
| `background/log.js`、`http.js` | 调试日志；带超时和重试的请求 |
| `content/spotify.js` | 读取 Spotify 页面；Spotify 改版时优先修改这里 |
| `content/main.js` | 歌曲变化、加载、页面视图、翻译和浮窗状态 |
| `content/sync.js` | 播放时钟与当前歌词行索引 |
| `content/lang.js` | 语言检测与 Edge/Chrome 内置翻译 |
| `content/lyrics.js` | 页面歌词视图和侧栏卡片的歌词行 |
| `content/view.js`、`card.js`、`picker.js` | 页面歌词视图、侧栏卡片、手动找词 |
| `content/pip.js` | 悬浮窗创建、渲染与生命周期 |
| `content/pip-state.js` | 浮窗纯函数（窗口切片、时钟、进度） |
| `content/spotify-lyrics.js` | Spotify 原生歌词上的翻译与当前行镜像 |
| `content/settings.js`、`content.css`、`settings.css` | 设置与样式 |
| `content/core.js` | 共享工具、日志和页面提示 |
| `popup/` | 工具栏弹窗 |
| `welcome/` | 安装后的欢迎页和“使用说明” |
| `docs/` | 审计、上游基线、浏览器检查记录 |
| `tests/` | Node 测试 |
| `scripts/` | 图标生成与打包 |
| `store/` | 隐私政策（不打进扩展包） |

## Spotify 页面变化时

Spotify DOM 相关逻辑集中在 `content/spotify.js`。它依赖的 `data-testid` 包括 `now-playing-widget-v2`、`context-item-link`、`now-playing-widget-v2-byline`、`lyrics-button`、`playback-position`、`playback-duration`、`progress-bar`、`global-nav-bar`、`now-playing-bar` 和 `cover-art-button`，并保留部分旧选择器名。`npm run e2e:play` 会报告缺失的页面元素。

## 许可证与署名

MusicMax Floating 基于 [Allouche-Adam/MusicMax](https://github.com/Allouche-Adam/MusicMax) 3.7.0（commit `b254faa`）。上游许可证是 **PolyForm Noncommercial 1.0.0**：允许带署名的非商业使用、修改和分享；商业用途需要向上游作者单独取得许可，详见 [LICENSE](LICENSE) 和 [CONTRIBUTING.md](CONTRIBUTING.md)。必须保留上游版权与许可证声明。

Spotify 是 Spotify AB 的商标。MusicMax Floating 与 Spotify 没有隶属或背书关系。
