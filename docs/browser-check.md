# Browser check — MusicMax Floating 0.1.0

Date: 2027-01-02

| Item | Value |
| --- | --- |
| OS | Arch Linux |
| Compositor | Hyprland 0.57.2 (Wayland) |
| Browser | Microsoft Edge 158.0.4370.45 stable |
| Node.js | 26.15.1 |
| Extension | unpacked checkout, `manifest.json` v0.1.0 |

## Completed

### Node suite and packaging

- `npm test`: **113 passed, 0 failed**.
- `npm run package`: 40 files per archive; Chromium 81.1 KB, Firefox 81.3 KB.
- Package contents checked by `tests/package.test.js`; the three removed modules
  (`ambient.js`, `sparkles.js`, `share.js`) are absent from the manifest.

### Edge 158, headless (CDP automation)

The unpacked extension was loaded with `--load-extension` in a fresh profile.

- Background service worker started.
- Toolbar popup loaded and showed `v0.1.0`; its title, settings labels and control text were
  Simplified Chinese.
- Popup settings rows were exactly: `translate`, `translateTo`, `extraSources`,
  `pipOpacity`, `pipFontSize`, `pipShowNeighbors`, `shortcuts`.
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

The 0.1 requirements that are actually verified are: extension load, the focused settings
and popup/welcome cleanup, the absence of removed features from the manifest, the floating
window's state rendering, translation display, progress, line seeking, closing behavior and
repeated open/close lifecycle. Native window permissions, always-on-top guarantees and the
initial size on Wayland are explicitly browser-managed and are not promised by this fork.
