# Browser check — MusicMax Floating 0.1.0

Date: 2027-01-02

| Item | Value |
| --- | --- |
| OS | Arch Linux |
| Compositor | Hyprland 0.57.2 (Wayland) |
| Browser | Microsoft Edge 158.0.4370.45 stable |
| Node.js | 26.15.1 |
| Extension | unpacked checkout, `manifest.json` v0.1.0 |
| Native host | Tauri 2.13.1, Rust 1.101.0, release binary 11.0 MiB |

## Completed

### Node suite and packaging

- `npm test`: **131 passed, 0 failed**.
- `npm run package`: 42 files per archive; Chromium 87.5 KB, Firefox 87.6 KB.
- Package contents checked by `tests/package.test.js`; the three removed modules
  (`ambient.js`, `sparkles.js`, `share.js`) are absent from the manifest.

### Edge 158, headless (CDP automation)

The Document PiP checks below were made before the native companion existed. Since it was
added, Document PiP is the fallback when the native host is absent; the checks still describe
that fallback path. The native window checks follow this section.

The unpacked extension was loaded with `--load-extension` in a fresh profile.

- Background service worker started.
- Toolbar popup loaded and showed `v0.1.0`; its title, settings labels and control text were
  Simplified Chinese.
- Popup settings rows were exactly: `translate`, `translateTo`, `extraSources`,
  `floatingOpacity`, `pipFontSize`, `pipShowNeighbors`, `shortcuts`.
- Removed rows (`alwaysOurs`, `karaoke`, `ambient`, etc.) were absent; the reset button was
  present; the popup's background `stats` message answered.
- Welcome page loaded with the Chinese heading and no old Always-use switch or pop-up
  picture.
- On `https://open.spotify.com/` (through a local HTTP proxy), the content-script world
  loaded with `SGL.spotify`, `SGL.createPip` and `SGL.pipState`; the page exposed
  `Document Picture-in-Picture`.
- The same content-script world exposed `SGL.lyricsState`, the shared intro-row helper.
- Pressing <kbd>P</kbd> on the Spotify page opened the floating window through the real
  `main.js` path; it had the PiP body class, the Chinese wrapper, the “请在 Spotify 中播放歌曲。”
  empty state and the clock. Pressing <kbd>P</kbd> again closed it.
- A direct `SGL.createPip()` test then checked the rendered window:
  - initial content-script window size in headless: **420 × 280**;
  - previous/current/next lines and their translations rendered;
  - source (`LRCLIB`) and time (`01:15 / 04:02`) rendered;
  - opacity and text-size CSS variables applied;
  - clicking the next line sought to 10 s;
  - <kbd>Esc</kbd> closed the window;
  - **10 open/close cycles** completed with the same PiP instance and no stuck state.
- The active-line and translation **helpers** are covered by Node tests. The Spotify DOM
  translation flow and real playback were not available in this profile (no account/login).
- The long-intro off-by-one fix is covered by `tests/lyrics-state.test.js`: the page view
  and PiP now use the same display rows, including the t=0 intro-break row. It was not
  exercised against a live Spotify recording in this profile.

### Native companion (Tauri 2 + Native Messaging)

The release binary was built with Tauri 2.13.1, installed to
`~/.local/lib/musicmax-floating/musicmax-floating` (11.0 MiB), and the Native Messaging host
manifest was written for Edge, Chrome and Chromium. The extension was loaded in a fresh
headless Edge 158 profile with a per-profile host manifest.

<p align="center"><img src="native-window.png" alt="MusicMax native window" width="420"></p>

- A direct host harness (Node, length-prefixed JSON over stdin/stdout) saw `ready`, sent a
  fake synced state, and rendered the window with **420 × 280** pixels, Hyprland class
  `Musicmax-floating`, title `MusicMax 悬浮歌词`, and `floating: true`.
- The card background was genuinely transparent: the screenshot above shows the desktop
  through the rounded card; the window has no title bar, no address bar and no browser
  controls. Desktop blur depends on the compositor; the CSS also applies its own
  `backdrop-filter`.
- Focus: while `kitty` with `nvtop` was active, launching the host left that window active
  and the native window at `focusHistoryID: 1`. Clicking the window later focuses it (the GTK
  dialog uses `focus_on_map(false)` only for the initial map). An unexpected focus change in
  one automated run coincided with the harness window being clicked while the test was
  running; the controlled focus test above did not steal focus.
- Dragging: a synthetic XTest drag on the header moved the window from `[750, 421]` to
  `[932, 356]`. The title bar controls remain clickable; an earlier run received a real
  `settings` action from the gear button.
- Extension integration: a fake Spotify player was injected into the page (title/artist,
  position/duration and progress bar); the extension performed a real LRCLIB lookup for
  首都/罗大佑. Pressing <kbd>P</kbd> opened the native window and it showed the same
  previous/current/next rows as the page view, with matching translation rows and progress
  (`00:31 / 05:31`). Pressing <kbd>P</kbd> again closed it; Document PiP was not opened.
- With the native host manifest removed, pressing <kbd>P</kbd> fell back to Document PiP and
  the browser pop-out opened instead. This path uses the same `slotModel`/`snapshot` code.
- `content/native-window.js` and `background/native.js` have Node tests with a fake
  runtime/port for the ready handshake, action forwarding and unexpected-close notification.
  `tests/native-window.test.js` guards the Tauri window options, the GTK dialog hint and the
  `focus_on_map(false)` call.

Not exercised in this run: actual signed-in Spotify playback, Chrome, Windows/macOS, Firefox
host installation, above-fullscreen stacking, and clicking a native lyric/note button all the
way back into a real seek/translation. Native clicks now use `pip.pressIndex`/`pip.pressSlot`;
the background relay's action forwarding is unit-tested.

### Native minimal overlay, geometry and Hyprland border rule

Additional checks after the minimal-overlay change (same day):

- With a temporary `XDG_CONFIG_HOME`, the native window rendered in minimal mode with only
  the current lyric and its translation; the card background was transparent.
- The host resized the window to 420×100, moved it to `[900, 300]`, and wrote
  `window.json`. A second launch with the same temporary config restored both the size and
  position. The test window was then closed.
- Hyprland's class rule for `Musicmax-floating` was set to
  `border_size = 0, no_shadow = true, no_blur = true`. A fresh window reported those effective
  values with `hyprctl getprop`; the 12-pixel-margin screenshot showed no cyan border, drop
  shadow or background blur. Before the rule, the same capture showed the 2px active border.
- The Lua rule uses `border_size`; in this Hyprland 0.57.2 build the `no_border` rule field was
  rejected as unknown and is not used.
- `npm test` still reported **131 passed, 0 failed**.

### Keeping the native window across workspaces

- Added `pin = true` to the same `Musicmax-floating` rule and reloaded Hyprland: `hyprctl
  reload` returned `ok` and `hyprctl configerrors` was empty.
- The existing native window was pinned with the Hyprland `pin` dispatcher; `hyprctl clients`
  then reported `pinned: true`.
- A fresh host process launched with a temporary `XDG_CONFIG_HOME` opened a second
  `Musicmax-floating` window; it also reported `pinned: true`, confirming the rule applies to
  new windows as well as the manually pinned one.
- No extension or native code changed for this behavior.

<p align="center"><img src="native-minimal.png" alt="MusicMax minimal transparent native window" width="420"></p>

### Configurable minimal lyric rows

- The new `nativeLineCount` setting (1, 3, 5, 7; default 1) and the shared `lineWindow`
  helper are covered by Node tests: the window stays centered on the current line, clips at
  song edges, keeps the empty current placeholder before the first timed line, and matches
  the three-slot fallback around the active line.
- A direct host harness opened the rebuilt native host with a temporary config directory and
  sent a fake synced state containing five rows plus translations. The **420 × 280** window
  rendered all five rows with the current row emphasized and translations beneath; the
  existing rule kept it pinned to all workspaces.
- The setting was not exercised through the real Spotify tab and extension popup in this
  run. Clicking a row and seeking through the live native bridge also remains for the
  signed-in Spotify session; the line-index action wiring is covered by source tests.

### Synced upload selection

- The live extension log showed `羅大佑 - 愛人同志` and `羅大佑 - 鹿港小鎮` being served
  from cache as plain LRCLIB results (31 and 25 lines); the lookup fetched only the first
  ranked candidate per source, so a plain upload could win a score tie even though LRCLIB
  has synced uploads for both songs.
- Against the current live LRCLIB result set, the updated ranking selects synced upload
  `28351910` (247 s, 31 lines) for 愛人同志 at 246.4 s, and synced `33552912` (284 s,
  28 lines) for 鹿港小鎮 at 284 s. Running the real LRCLIB source through the lookup now
  ends in `→ LRCLIB (synced)` for both.
- Node tests cover the ranking tiebreak and the one-time cache recheck of old plain LRCLIB
  entries; manual picks remain usable. The saved entries in the signed-in browser were not
  reloaded for this check.

### Very short native window

- The active native window had been manually resized to **1099 × 44**. At that height the
  current lyric plus its translation overflowed and was visibly clipped.
- The native CSS now hides the current translation and keeps the current line on one line
  with ellipsis at 80 px or less. A headless Edge render of the real native UI
  HTML/JS/CSS at **420 × 44** with a fake synced row showed the line fully visible and the
  translation hidden.
- The rebuilt native host is installed. The already-running window still uses the old
  binary until the extension is reloaded and the window is reopened.

### Edge 158, headed on Hyprland 0.57.2

A separate test profile was launched on Wayland. The extension and the actual Document
Picture-in-Picture path were exercised again.

- The PiP opened as a separate Hyprland **floating** client with app class `Microsoft-edge`.
- The internal PiP document (`document.title`) was `MusicMax 悬浮歌词`.
- The **native** window title inherited the opener's page title in this run, not the
  internal PiP title. Hyprland window rules should therefore not rely on the PiP title
  alone.
- `pinned` was `false` in `hyprctl clients`; no separate always-on-top setting was added by
  this extension. Always-on-top remains browser-managed behavior, not a guarantee we make.
- The requested 420 × 280 initial size was **not reliably honored** in headed Wayland
  runs: Edge often reused the opener window's size. `preferInitialWindowPlacement: true`
  plus a delayed opener `resizeTo(420, 280)` sometimes settled the window at 420 × 280 and
  sometimes still hit `NotAllowedError` (“resizeTo() requires user activation in document
  picture-in-picture”). The shared UI therefore treats 420 × 280 as a request, not a
  guarantee, and centers a compact card with a dark fallback when the browser hands it a
  larger window.
- When the window is larger than the compact breakpoint, the PiP header shows a compact
  button (“缩到 420×280”). A real click inside the PiP window was tested through CDP
  `Input.dispatchMouseEvent`: it resized a 1536 × 864 window to 420 × 280. This is the
  reliable user-driven fallback when the opener's delayed `resizeTo` is refused.
- A raw secure-context test with `html`/`body` set transparent and a white overlay behind
  the PiP showed the content area painted **opaque white** by Edge, not the page behind it.
  A transparent desktop window is therefore not available through Document PiP on this
  Edge/Wayland build.
- The PiP window also draws an Edge address/title bar above the page. Page CSS cannot hide
  it or turn the native frame transparent. Removing the browser frame or making the window
  truly transparent would require a native shell (for example Tauri) rather than Document
  Picture-in-Picture.
- No Hyprland placement, click-through or fixed-size rules were added, because the observed
  window identity is generic (`Microsoft-edge`) and the title is not stable.

## Not completed in this environment

These need a signed-in Spotify profile or a desktop interaction that automation cannot
honestly simulate:

- Real Spotify playback: current song detection, Spotify-native lyric mirroring, pause,
  resume, seek and track switch.
- Live LRCLIB / Genius / NetEase lookup and cached replay against real Spotify tracks.
- Translation download/success/failure in the actual Edge profile.
- Stacking visually above another application, multi-monitor behavior and scale factors.
- Spotify tab refresh with the PiP open.
- Firefox runtime check; only the packaging test ran.

The source/matching/LRC/cache/translation/clock tests cover the corresponding logic. The
live Spotify path remains the existing `npm run e2e:login` / `npm run e2e:play -- <track>`
flow; it needs a Widevine-capable browser and a Spotify login.

## Interpretation

The verified requirements now include: extension load, the focused settings and popup/welcome
cleanup, the absence of removed features from the manifest, browser fallback PiP rendering,
the native window's real transparency, minimal overlay, focus behavior, drag, resize and
geometry persistence, state rendering, translation display and open/close lifecycle. A
class-matched Hyprland window rule removes the compositor's own border, shadow and blur.
Hyprland keeps the floating native window above tiled windows, not above a focused fullscreen
window or another floating window; that stacking remains compositor policy. Firefox, Chrome
and Windows/macOS native runs remain unverified.
