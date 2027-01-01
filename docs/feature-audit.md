# Feature audit for MusicMax Floating 0.1

Audit date: 2027-01-02. Upstream baseline: `b254faa` (MusicMax 3.7.0).

The upstream README describes a different file layout from the real 3.7.0 checkout. This
audit follows the code, not the README names. No file was removed based on its name alone.

Post-audit update: the optional native floating window (Tauri 2 + Native Messaging) described
in `DECISIONS.md` and `native/README.md` was added after this audit; it defaults to a minimal
transparent overlay and remembers its manually resized geometry. The extension package still
contains no native binary and never fetches lyrics from the native host.

## Kept capabilities

| Capability | Entry points | Notes |
| --- | --- | --- |
| Spotify song / playback state | `content/spotify.js`, `content/main.js` | Keep the adapter; it remains the only file that reads Spotify's DOM. |
| LRCLIB, Genius, NetEase | `background/index.js`, `background/lookup.js`, `background/sources/*` | Keep automatic lookup, fallback, permissions, source selection and manual search. |
| Matching, LRC parsing, cache | `background/match.js`, `background/lrc.js`, `background/cache.js` | Keep. `rank` prefers synced uploads on equal scores; `CACHE_SELECTION` rechecks old plain LRCLIB caches once. |
| Playback clock and line index | `content/sync.js` (`parseClock`, `createClock`, `activeIndex`) | Keep. The karaoke-only `syllables`, `songRate` and `fillDuration` helpers are removed. |
| Translation | `content/lang.js`, `content/main.js`, `content/spotify-lyrics.js` | Keep detection, Chrome Translator API status/download and all user-facing failure notes. |
| Manual "Wrong lyrics?" | `content/picker.js`, `content/main.js`, background `search`/`choose`/`reset` | Keep. |
| In-page big view and sidebar card | `content/view.js`, `content/card.js`, `content/lyrics.js` | Keep, simplified: no ambient, karaoke, romanization, share or fullscreen. |
| Floating lyrics | `content/pip.js`, `background/native.js`, `content/native-window.js`, `native/` | Rewritten as a compact three-line browser window, plus the optional Tauri native window (default minimal transparent overlay) with Document PiP as fallback. |

## Removals and dependencies

| Feature | Entry point | Dependencies found | Settings keys | Removal condition / result |
| --- | --- | --- | --- | --- |
| Ambient Light | `SGL.createAmbient()` in `content/main.js` | `content/ambient.js`; cover theme from `background/color.js`; CSS `.sgl-glow`, `.sgl-view-ambient`, `.sgl-lyrics-ambient`, `[data-sgl-*]`; `main.js` pulse and light intervals | `ambient`, `ambientSpotify`, `glow`, `pulse`, `background` | Removed. Cover color stays because the view/card still use the tint. |
| Karaoke Fill | `content/lyrics.js`, `content/spotify-lyrics.js` | `sync.syllables/songRate/fillDuration`; `SpotifyLyrics.startFill`; CSS `@property --sgl-fill`, `.is-karaoke`, `.is-filling`, `.sgl-sp-fill`; `content/main.js` settings wiring | `karaoke` | Removed. Playback sync (`activeIndex` and the clock) is unchanged. |
| Romanization | `SGL.lang.romanize`, `computeExtras` in `content/main.js` | `content/lang.js` romanization tables; `main.js` `loadingRomaji`, `romajiFor`, `romajiByText`; background `romaji` handler, `lookup.romaji`, `NetEase.fetchRomaji`; CSS `.sgl-roma`; `onNote` messages; tests | `romanize` | Removed. Translation remains independent. |
| Sparkles / secret effects | `SGL.createSparkles()` in `content/main.js` | `content/sparkles.js`; main `secretStars`/`secretCursor`; `SpotifyLyrics.sync` star callback; CSS `.sgl-sparkles`; settings and tests | `secretStars`, `secretCursor` | Removed. |
| Share a line | `SGL.createShare()` in `content/main.js` | `content/share.js`; share callbacks in view/card/lyrics; context-menu listener; background `coverData`; CSS `.sgl-menu`; settings none | none | Removed. Right-click on lyrics no longer triggers an extension menu. |
| Fullscreen lyrics | `view.toggleFullscreen()` and `F` key | `content/view.js` fullscreen button/listener; `content/card.js` button; `main.js` fullscreen checks; CSS `:fullscreen` | none | Removed. The view still opens inside Spotify's Now Playing view, with overlay fallback. |
| Always use MusicMax lyrics | `content/main.js` override path | `alwaysOurs` setting; override/hide Spotify CSS; reading/lighting Spotify lyrics; fallback notices; `waitingForOurs`; `fullscreen` integration; click interception | `alwaysOurs` | Removed for 0.1. It is not part of the target settings and its override path is the largest source of page-status ambiguity. Spotify's own lyrics now stay visible when they exist. |
| Page-only visual settings | `content/settings.js` | `textSize`, `align`, `fade`, `breakDots`, `translationSize`, old `background` | those keys | Removed. The simplified page uses fixed defaults; the floating window has its own font and opacity controls. |
| Old Pop-out UI | `content/pip.js` | `SGL.LyricsList` inside the PiP, cover image, ambient background, play/prev/next buttons, extras button | `background` was its only UI setting | Replaced. PiP no longer owns a second lyrics engine; it receives computed lines, active index, translations and progress from `main.js`. |

## Settings after simplification

Target keys: `translate`, `translateTo`, `extraSources`, `shortcuts`, `nativeMinimal`,
`nativeLineCount`, `floatingOpacity`, `pipFontSize`, `pipShowNeighbors`, plus the existing
master `enabled` and troubleshooting `verbose`. Unknown or obsolete saved keys are ignored at
load time, so upgrading from an older install cannot fail startup. A reset action restores
the defaults.

## Browser/build constraints checked

- MV3 manifest; the Firefox package still receives an event-page background and gecko id.
- `nativeMessaging` was added for the optional native companion; Genius and NetEase remain
  optional host permissions. There is still no React or build-step migration of the extension.
- The extension package has no build step and contains no native binary. The native host is a
  separately built Tauri 2 app (`native/`) and is optional.
- Document Picture-in-Picture remains the browser-managed fallback. The native window targets
  transparency/frameless/always-on-top on Linux/X11, defaults to a minimal overlay with
  configurable synced rows (default 1 line; `nativeLineCount` 1/3/5/7), and stores manual
  size/position in `window.json`. Hyprland still draws its own decorations; removing them
  requires the documented class-matched window rule, and keeping the window on every
  workspace uses that rule's
  `pin = true`. Stacking, compositor blur and pinning remain compositor policy, and
  click-through is not claimed.
- Unit tests cover Node-only logic. The browser PiP and the native host were checked live in
  Edge 158; real signed-in Spotify playback paths still need a Spotify profile.

The check was carried out in Edge 158 on Arch/Hyprland; results and remaining Spotify-login
checks are in [browser-check.md](browser-check.md). The Node suite passes with 131 tests. The
extension UI is Simplified Chinese; source ids stay in English internally and are mapped to
display labels (NetEase → 网易云音乐).
