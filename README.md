<div align="center">

<img src="icons/icon128.png" alt="MusicMax Floating" width="96" height="96">

<h1>MusicMax Floating</h1>

<p><b>为 Spotify Web 补全缺失歌词，并提供真正透明、无边框、始终置顶的悬浮歌词窗口。</b><br>
基于 <a href="https://github.com/Allouche-Adam/MusicMax">Allouche-Adam/MusicMax</a> 的非商业精简分支。<br>
版本 0.1.2 · 上游 MusicMax 3.7.0（commit <code>b254faa</code>）· 简体中文界面</p>

<p><a href="https://github.com/HERO-WPC/MusicMax-Floating/actions/workflows/test.yml"><img src="https://github.com/HERO-WPC/MusicMax-Floating/actions/workflows/test.yml/badge.svg" alt="Tests"></a> · <a href="https://github.com/HERO-WPC/MusicMax-Floating">GitHub 仓库</a> · <a href="https://github.com/HERO-WPC/MusicMax-Floating/issues">问题反馈</a></p>

</div>

> [!NOTE]
> MusicMax Floating 是独立的非官方精简分支，与 Spotify 或上游 MusicMax 作者没有隶属或背书关系。
> 上游的 PolyForm Noncommercial 许可证和署名要求继续适用。

## 它能做什么

MusicMax Floating 保留 MusicMax 查找、同步和翻译缺失歌词的能力，并用可选的 Tauri 原生悬浮窗替代原来由浏览器绘制的 Document Picture-in-Picture 窗口。没有安装原生伴侣时，仍回退到 Document PiP。

- 识别 Spotify Web 当前歌曲。
- 自动搜索 LRCLIB；开启 Genius 和网易云音乐的可选站点授权后，用它们继续兜底。
- 保留“歌词不对？”手动搜索、手动选择和歌词缓存。
- 根据 Spotify 的播放位置文本同步当前歌词行，支持暂停、恢复和拖动进度。
- 使用 Edge/Chrome 内置翻译，在每行歌词下显示译文；目标语言可选。
- 原生悬浮窗：默认极简透明，默认只显示当前句（有译文时带译文），可在设置中选择显示 1/3/5/7 行同步歌词；关闭极简后显示完整卡片。可手动缩放并记住大小/位置，始终置顶、不抢焦点。
- 未安装原生伴侣时，自动回退到 Document Picture-in-Picture 悬浮窗。
- 对 Spotify 没有歌词的歌曲保留页面内歌词视图（放进 Spotify 的 Now Playing 视图，失败时覆盖在主区域）和侧栏歌词卡片。
- 保留工具栏弹窗、已保存歌词统计和调试日志。
- 界面为简体中文；歌词来源名称中的 NetEase 显示为“网易云音乐”。

0.1 移除：环境光、卡拉 OK 填充、罗马音、星光特效、歌词图片分享、全屏歌词和“始终使用 MusicMax 歌词”。对应的模块、设置、样式、消息处理和测试也一并删除。

## 环境要求

- **Chromium 浏览器：** 当前稳定版 Microsoft Edge 或 Chrome。页面内歌词和翻译需要 Chromium；浏览器回退悬浮窗需要 Document Picture-in-Picture 与内置 Translator API。
- **原生悬浮窗（可选）：** Linux 上需要额外构建/安装原生伴侣；当前在 Edge + Hyprland/XWayland 上验证，Chrome 共用同一 Chromium host 路径但未单独实测。需要 Rust/Cargo 和 Tauri 2 的 Linux 依赖（如 `webkit2gtk-4.1`、`gtk3`）。
- **Firefox：** 仍然按上游结构生成 Firefox 兼容包，但翻译和悬浮窗（Document PiP 与当前的原生 host）只在 Chromium 浏览器验证；页面内歌词、来源查询、缓存和同步逻辑保持一致。
- **Spotify：** 只支持 [open.spotify.com](https://open.spotify.com) 网页播放器，不支持 Spotify 桌面客户端。

## 从源码安装

```sh
git clone https://github.com/HERO-WPC/MusicMax-Floating.git
cd MusicMax-Floating
npm install
npm test
npm run package
```

然后在浏览器中加载：

1. 打开 `edge://extensions`（或 `chrome://extensions`），开启 **开发者模式**。
2. 点击 **加载已解压的扩展程序**，选择这个仓库目录。
3. 刷新 [open.spotify.com](https://open.spotify.com)。

修改扩展代码后，需要在 `edge://extensions` 对 MusicMax 点击一次 **重新加载**，再刷新 Spotify
标签页；仅重启浏览器或刷新 Spotify 不一定会替换已注册的 Service Worker。重载后可在工具栏
弹窗确认版本号（当前为 v0.1.2），后台调试日志也会记录启动版本和缓存版本。

### 启用原生悬浮窗（可选）

只安装扩展时，按 `P` 打开的是浏览器 Document PiP。要使用透明无边框的原生窗口，需要额外构建并安装伴侣：

```sh
npm run native:build
npm run native:install
```

安装脚本会把原生程序装到 `~/.local/lib/musicmax-floating/`，并给 Edge、Chrome、Chromium 写入 Native Messaging host 清单。然后必须在 `edge://extensions` 点击一次 **重新加载**，并刷新 Spotify 标签页——旧的内容脚本没有新的桥接代码和 `nativeMessaging` 权限。

> [!TIP]
> **Hyprland：** 原生内容本身是透明的，但 Hyprland 仍会在窗口外侧画自己的边框、阴影和背景模糊。要真正只剩歌词，需要给稳定类名 `Musicmax-floating` 加一条窗口规则。Hyprland 0.57 的 Lua 配置示例：
>
> ```lua
> hl.window_rule({
>   name = "user-musicmax-native-transparent",
>   match = { class = "^Musicmax-floating$" },
>   border_size = 0,
>   no_shadow = true,
>   no_blur = true,
>   pin = true, -- 切换工作区后仍显示；不需要可删掉
> })
> ```
>
> `pin = true` 把悬浮歌词固定到所有工作区，切换工作区后仍然显示。本仓库不会自动改你的
> 合成器配置；其他合成器需要关闭对应的窗口装饰，并自行设置所有工作区显示规则。

默认 host 清单按当前仓库路径计算 unpacked 扩展 ID。商店或换目录解压的扩展需要显式传入 ID：

```sh
npm run native:install -- --extension-id <扩展 ID>
```

更详细的原生构建、权限和限制见 [native/README.md](native/README.md)。

`npm run package` 只生成扩展包，不含原生伴侣。它会生成：

- `dist/musicmax-floating-0.1.2.zip`：Chromium
- `dist/musicmax-floating-0.1.2-firefox.zip`：Firefox

## 使用

1. 在 Spotify Web 播放歌曲。
2. Spotify 没有歌词时，播放栏里的麦克风按钮会亮起。点击它，或按 <kbd>L</kbd>，打开 MusicMax 歌词视图。
3. 按 <kbd>P</kbd>，或点击 Spotify 麦克风旁的按钮，打开/关闭悬浮窗。安装了原生伴侣时优先打开原生窗口；没有安装时回退到 Document PiP。原生窗口内按 <kbd>Esc</kbd> 或 <kbd>P</kbd> 也可关闭。极简模式下窗口内没有可见按钮。
4. 从歌词视图的齿轮、浏览器工具栏的 MusicMax 图标，或完整卡片上的齿轮打开设置。极简模式下请使用工具栏的 MusicMax 图标。

| 快捷键 | 作用 |
| :---: | --- |
| <kbd>L</kbd> | 打开/关闭页面内歌词 |
| <kbd>P</kbd> | 打开/关闭悬浮窗 |
| <kbd>Esc</kbd> | 关闭悬浮窗或页面内歌词 |
| 点击同步歌词行 | 跳到歌曲对应位置 |

在 Spotify 搜索框、设置面板或手动歌词搜索框里输入时，快捷键不会触发。

### 悬浮窗

- **原生窗口（优先）：** 按 <kbd>P</kbd> 时，如果原生伴侣已安装，则启动一个独立的 Tauri 窗口。**默认极简透明**：窗口背景真正透出桌面，显示当前句（有译文时带译文），同步歌词行数可在设置中选择 1/3/5/7 行（默认 1 行，即只显示当前句）；标题、进度和按钮隐藏。窗口没有地址栏和系统标题栏，始终置顶、不抢焦点，可拖动，也可从边缘手动缩放。默认大小为 420×280，最小 160×44；手动调整后，下次打开会恢复上次的大小和位置。窗口高度不超过 80px 时只保留当前句，译文暂时隐藏，拉高后恢复。
- **完整卡片（可切换）：** 在设置里关闭“极简：只显示歌词（背景全透明）”，窗口会显示上一句/当前句/下一句、来源、进度和操作按钮，并按不透明度、字号和“显示前后句”设置渲染。极简模式的行数设置只影响极简窗口。
- **浏览器回退：** 原生 host 缺失或启动失败时，自动使用 Document Picture-in-Picture。扩展包本身不包含原生二进制；必须在浏览器扩展页重新加载一次新版本才会带 `nativeMessaging` 权限。

<p align="center"><img src="docs/native-minimal.png" alt="MusicMax 极简透明原生悬浮窗" width="420"><br><sub>极简模式默认 1 行、手动缩小后：内容区只有当前句和译文，边框/阴影/模糊由 Hyprland 规则去掉。</sub></p>
<p align="center"><img src="docs/native-window.png" alt="MusicMax 原生悬浮窗的完整卡片" width="420"><br><sub>关闭极简后的完整卡片。</sub></p>
- 页面视图和悬浮窗共用 `content/lyrics-state.js` 的显示行，原生窗口和浏览器 PiP 又共用 `content/pip-state.js` 的 `lineWindow`/`slotModel` 和 `content/pip.js` 的 `snapshot`，所以长前奏时当前行和译文不会错开一行，极简窗口多行也使用同一套当前行。
- 同步歌词显示上一句/当前句/下一句；无时间轴的歌词显示纯文本列表，不伪造高亮。
- 来源有时间轴时，点击歌词行会跳转；镜像 Spotify 原生歌词时，点击会交给 Spotify 跳转。极简模式下可见的歌词行仍可点击。原生窗口把点击、设置和关闭动作发回扩展，复用浏览器 PiP 的同一套处理。
- 极简开关、极简行数、面板不透明度、字号和是否显示前后句保存在设置中。极简模式默认开启，背景完全不依赖不透明度；字号同时作用于极简和完整卡片；关闭极简后，`floatingOpacity`（默认 78，旧版 `pipOpacity` 不再沿用）才决定卡片背景的透明度。
- 手动调整后的窗口大小和位置保存在 `~/.config/com.musicmax.floating/window.json`（Linux）；删除该文件即可恢复到默认的 420×280。
- 旧版扩展没有 `nativeMessaging` 权限。安装原生 host 后，必须在浏览器扩展页点击“重新加载”，并刷新 Spotify 标签页。

**原生窗口的限制：** 当前在 Linux + Edge/Chrome + Hyprland/X11 上验证。Hyprland 会把浮动窗口放在平铺窗口之上，但聚焦的全屏窗口或另一个浮动窗口仍可能盖住它；这是合成器的策略。没有鼠标穿透。在 Hyprland 下要完全去掉合成器的边框、阴影和背景模糊，需要上面那条窗口规则；否则这些装饰会出现在透明内容之外。窗口规则里的 `pin = true` 才会让它在切换工作区后继续显示。窗口极矮（≤80px）时会隐藏译文，避免当前句被裁切。翻译首次下载语言包仍需要浏览器用户激活，在原生窗口里的点击不算浏览器激活；在 Spotify 页面或弹窗里的点击可以完成下载。

**浏览器回退的已知限制：** Document PiP 仍由浏览器绘制，以下限制不会消失：

- PiP 的窗口外框、地址栏/标题栏由 Edge 绘制，网页 CSS 无法隐藏。
- 即使把页面根节点和 body 设为透明，Edge/Wayland 的 PiP 内容区仍由浏览器画成不透明底色；真正的桌面透明由原生窗口解决。
- 初始 420×280 尺寸在 Wayland 下可能被浏览器忽略；回退实现会尝试缩回，并在无法缩小时显示“缩到 420×280”按钮。

详细记录见 [docs/browser-check.md](docs/browser-check.md) 和 [native/README.md](native/README.md)。

## 歌词来源与隐私

歌曲在 **[LRCLIB](https://lrclib.net)** 上查找，这是一个开放、社区维护、带公开 API 的歌词库。

**Genius** 和 **网易云音乐（NetEase）** 默认关闭，开启时需要授予可选站点权限。开启后，LRCLIB 没有结果时会继续查询它们，也会加入手动搜索，并可能提供带时间轴的歌词。

扩展只向歌词服务发送**歌名、歌手和时长**，以及用于提取背景色的封面地址。没有账号、追踪或分析。翻译通过 Edge/Chrome 内置翻译在本机完成。可选的原生伴侣只通过本机 Native Messaging 接收扩展算好的歌词状态，不访问网络。设置、已保存歌词和调试日志保存在扩展存储中。完整说明见 [store/privacy-policy.md](store/privacy-policy.md)。

## 测试

```sh
npm test             # Node 单元与回归测试（Node 22+），当前 131 项
npm run test:live    # 真实查询 LRCLIB、Genius、NetEase
npm run e2e:login    # 首次登录 Spotify 测试 profile（Brave；可用 MUSICMAX_BROWSER 指向其他浏览器）
npm run e2e:play -- <track>
npm run icons        # 重绘 icons/*.png
npm run native:build # 构建 Tauri 原生伴侣（需要 Rust/Cargo）
npm run native:install # 安装原生 host 并注册到本机浏览器
npm run package      # 先跑测试，再生成 Chromium 和 Firefox 扩展包
```

Node 测试覆盖来源查询、匹配、LRC、缓存、翻译辅助、设置、打包、浮窗纯函数、原生桥和若干架构约束。Spotify DOM、真实播放、Document PiP 与原生窗口仍需要浏览器检查；记录在 [docs/browser-check.md](docs/browser-check.md)。真实 Spotify 账号下的完整回归可使用 `npm run e2e:login` / `npm run e2e:play`。

## 项目结构

| 路径 | 作用 |
| --- | --- |
| `manifest.json` | 扩展清单（MV3） |
| `background/index.js` | Service Worker：消息处理与模块装配 |
| `background/native.js` | Native Messaging 原生窗口端口、握手与动作转发 |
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
| `content/lyrics-state.js` | 页面视图与浮窗共用的显示行（含前奏占位行） |
| `content/lyrics.js` | 页面歌词视图和侧栏卡片的歌词行 |
| `content/view.js`、`card.js`、`picker.js` | 页面歌词视图、侧栏卡片、手动找词 |
| `content/pip.js` | 浏览器悬浮窗创建、渲染、快照与生命周期 |
| `content/native-window.js` | 内容脚本到原生窗口的桥接与回退 |
| `content/pip-state.js` | 浮窗纯函数（窗口切片、时钟、进度、原生共用 slot 模型） |
| `content/spotify-lyrics.js` | Spotify 原生歌词上的翻译与当前行镜像 |
| `content/settings.js`、`content.css`、`settings.css` | 设置与样式 |
| `content/core.js` | 共享工具、日志和页面提示 |
| `popup/` | 工具栏弹窗 |
| `welcome/` | 安装后的欢迎页和“使用说明” |
| `native/` | 可选的 Tauri 2 原生悬浮窗（Rust、Native Messaging host、UI） |
| `docs/` | 审计、上游基线、浏览器检查记录 |
| `tests/` | Node 测试 |
| `scripts/` | 图标生成、扩展打包、原生 host 安装 |
| `store/` | 隐私政策（不打进扩展包） |

## Spotify 页面变化时

Spotify DOM 相关逻辑集中在 `content/spotify.js`。它依赖的 `data-testid` 包括 `now-playing-widget-v2`、`context-item-link`、`now-playing-widget-v2-byline`、`lyrics-button`、`playback-position`、`playback-duration`、`progress-bar`、`global-nav-bar`、`now-playing-bar` 和 `cover-art-button`，并保留部分旧选择器名。`npm run e2e:play` 会报告缺失的页面元素。

## 许可证与署名

MusicMax Floating 基于 [Allouche-Adam/MusicMax](https://github.com/Allouche-Adam/MusicMax) 3.7.0（commit `b254faa`）。上游许可证是 **PolyForm Noncommercial 1.0.0**：允许带署名的非商业使用、修改和分享；商业用途需要向上游作者单独取得许可，详见 [LICENSE](LICENSE) 和 [CONTRIBUTING.md](CONTRIBUTING.md)。必须保留上游版权与许可证声明。

Spotify 是 Spotify AB 的商标。MusicMax Floating 与 Spotify 没有隶属或背书关系。

原生伴侣使用 Tauri 2 及其依赖，遵循它们各自的许可证（Tauri 为 MIT/Apache-2.0）；MusicMax Floating 自身代码仍为 PolyForm Noncommercial 1.0.0。
